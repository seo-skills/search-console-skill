#!/usr/bin/env node
// search-console: the counting behind the search-console skill, so no figure is worked out
// by hand. Reads Search Console rows from SEOmator's API or from saved responses.
// No dependencies. Node 18 or newer (global fetch).

import { readFileSync, writeFileSync } from 'node:fs';

const VERSION = '0.1.0';
const USAGE = `search-console ${VERSION}

Compare two periods (a drop, or whether a change worked):
  node search-console.mjs compare --before before.json --after after.json [filters]
  node search-console.mjs compare --project proj_... --before 2026-10-06..2026-11-02 --after 2026-11-10..2026-12-07 [filters]
Queries close to page one (positions 4 to 20):
  node search-console.mjs striking --gsc rows.json | --project proj_... [--start D --end D]
How concentrated the site's clicks are, and how many pages draw one:
  node search-console.mjs share --pages pages.json --queries queries.json | --project proj_...

Files are saved query_search_console responses ({"rows": [...], "totals": {...}, "period": {...}}).
compare and striking need rows with a query (and a page, for the page tables); share needs
one response by page and one by query.

Options:
  --country all|xx       API only: country to read (default all)
  --branded all|non_branded|branded   API only (default non_branded)
  --queries file.txt     compare: keep only these queries, one per line (a frozen query set)
  --pages file.txt       compare: keep only these page URLs, one per line
  --page-contains text   compare: keep pages whose URL contains text (repeatable)
  --min-impressions N    striking: least impressions in the window (default 100)
  --max-rows N           API only: stop after N rows per call (default 25000)
  --json out.json        also write every result as JSON
`;

// Google's list of Search Console data anomalies names a logging error over these days
// that misreported impressions, CTR and position; clicks were not affected.
// https://support.google.com/webmasters/answer/6211453
const LOGGING_BREAK = { start: '2025-05-13', end: '2026-04-27' };
const MOVE = 0.1; // a count that moved 10% or more rose or fell; less is flat
const POSITION_MOVE = 1; // a median same-query move of a whole place or more
const TOP_QUERIES = 20; // the same-query test reads the period's 20 queries with most clicks
const AI_SHAPED_CTR = 0.001; // 0.1% or less at positions 4-10: answers above the result take the clicks

function fail(message, code = 2) {
  console.error(`search-console: ${message}`);
  process.exit(code);
}

function parseArgs(argv) {
  const [command, ...rest] = argv;
  if (!command || command === '--help' || command === '-h') { console.log(USAGE); process.exit(0); }
  if (command === '--version') { console.log(VERSION); process.exit(0); }
  if (!['compare', 'striking', 'share'].includes(command)) fail(`unknown command ${command}\n\n${USAGE}`);
  const args = { command, country: 'all', branded: 'non_branded', pageContains: [], minImpressions: 100, maxRows: 25000 };
  for (let i = 0; i < rest.length; i++) {
    const key = rest[i];
    const next = () => {
      if (i + 1 >= rest.length) fail(`${key} needs a value`);
      return rest[++i];
    };
    if (key === '--project') args.project = next();
    else if (key === '--before') args.before = next();
    else if (key === '--after') args.after = next();
    else if (key === '--gsc') args.gsc = next();
    else if (key === '--pages') args.pages = next();
    else if (key === '--queries') args.queries = next();
    else if (key === '--page-contains') args.pageContains.push(next());
    else if (key === '--start') args.start = next();
    else if (key === '--end') args.end = next();
    else if (key === '--country') args.country = next();
    else if (key === '--branded') args.branded = next();
    else if (key === '--min-impressions') args.minImpressions = Number(next());
    else if (key === '--max-rows') args.maxRows = Number(next());
    else if (key === '--json') args.json = next();
    else fail(`unknown option ${key}\n\n${USAGE}`);
  }
  return args;
}

// ---------- data ----------

const num = (v) => (typeof v === 'number' ? v : Number(v) || 0);
const normRow = (r) => ({
  query: typeof r.query === 'string' ? r.query.toLowerCase() : undefined,
  page: r.page,
  clicks: num(r.clicks),
  impressions: num(r.impressions),
  position: num(r.position),
});

function pacificDay(offsetDays = 0) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function dayRange(text) {
  const m = /^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/.exec(text ?? '');
  if (!m) fail(`a period is START..END, such as 2026-10-06..2026-11-02 (got ${text})`);
  return { start: m[1], end: m[2] };
}

async function apiQuery(args, body) {
  const key = process.env.SEOMATOR_API_KEY;
  if (!key) fail('set SEOMATOR_API_KEY (an organization API key; read-only is enough), or pass saved files');
  const base = (process.env.SEOMATOR_API_URL || 'https://api.seomator.com').replace(/\/$/, '');
  const url = `${base}/v1/projects/${encodeURIComponent(args.project)}/search-console/query`;
  const rows = [];
  let cursor;
  let first;
  do {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'x-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({ country: args.country, branded: args.branded, ...body, limit: 1000, ...(cursor ? { cursor } : {}) }),
    });
    const text = await res.text();
    if (!res.ok) fail(`SEOmator API answered ${res.status}: ${text.slice(0, 300)}`);
    const json = JSON.parse(text);
    first ??= json;
    rows.push(...json.rows);
    cursor = json.nextCursor;
  } while (cursor && rows.length < args.maxRows);
  return { ...first, rows: rows.slice(0, args.maxRows), nextCursor: cursor ?? null };
}

function readSaved(file) {
  let data;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    fail(`can't read ${file}: ${error.message}`);
  }
  return Array.isArray(data) ? { rows: data } : data;
}

function describe(resp, source) {
  return {
    source,
    rows: (resp.rows ?? []).map(normRow),
    totals: resp.totals ?? null,
    period: resp.period ? { start: resp.period.start ?? resp.period.startDate, end: resp.period.end ?? resp.period.endDate } : null,
    country: resp.country ?? null,
    branded: resp.branded ?? null,
    truncated: Boolean(resp.nextCursor),
  };
}

// ---------- shared counting ----------

const sum = (rows, f) => rows.reduce((s, r) => s + r[f], 0);
const ctrOf = (clicks, impressions) => (impressions ? clicks / impressions : null);
const weightedPosition = (rows) => {
  const imp = sum(rows, 'impressions');
  return imp ? rows.reduce((s, r) => s + r.position * r.impressions, 0) / imp : null;
};

// One line per query, its pages folded together (position weighted by impressions).
function byQuery(rows) {
  const map = new Map();
  for (const r of rows) {
    if (!r.query) continue;
    const q = map.get(r.query) ?? [];
    q.push(r);
    map.set(r.query, q);
  }
  return new Map(
    [...map].map(([query, rs]) => [query, { query, clicks: sum(rs, 'clicks'), impressions: sum(rs, 'impressions'), position: weightedPosition(rs) }]),
  );
}

function bands(queries) {
  const out = { '1-3': 0, '4-10': 0, '11-20': 0 };
  for (const q of queries.values()) {
    const p = q.position;
    if (p === null) continue;
    if (p < 3.5) out['1-3']++;
    else if (p < 10.5) out['4-10']++;
    else if (p < 20.5) out['11-20']++;
  }
  return out;
}

const overlaps = (period, span) => period && period.start <= span.end && period.end >= span.start;
const days = (p) => (p ? Math.round((Date.parse(p.end) - Date.parse(p.start)) / 86400000) + 1 : null);
const direction = (before, after) => {
  if (!before) return after > 0 ? 'up' : 'flat';
  const change = (after - before) / before;
  return change <= -MOVE ? 'down' : change >= MOVE ? 'up' : 'flat';
};

// Median same-query position move over the before period's top queries by clicks.
// A query that no longer shows counts as the largest fall. Positive means worse.
function sameQueryMove(before, after) {
  const top = [...before.values()].sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions).slice(0, TOP_QUERIES);
  if (!top.length) return { median: null, read: 0, gone: 0 };
  const moves = top.map((q) => {
    const a = after.get(q.query);
    return a && a.position !== null ? a.position - q.position : Infinity;
  });
  const sorted = [...moves].sort((x, y) => x - y);
  const mid = sorted.length / 2;
  const median = sorted.length % 2 ? sorted[Math.floor(mid)] : (sorted[mid - 1] + sorted[mid]) / 2;
  return { median, read: top.length, gone: moves.filter((m) => m === Infinity).length };
}

function positionDirection(move) {
  if (move.median === null || Number.isNaN(move.median)) return 'unknown';
  if (move.median >= POSITION_MOVE) return 'down';
  if (move.median <= -POSITION_MOVE) return 'up';
  return 'held';
}

// The readings: clicks first, as counts; positions from the same queries, not an average.
function classify(clicks, impressions, positions) {
  if (positions === 'unknown') return 'not classed: no query appears in both periods';
  if (clicks === 'down') {
    if (impressions === 'down' && positions === 'down') return 'ranking loss';
    if (positions !== 'down' && impressions !== 'down') return 'reward loss';
    if (positions === 'held' && impressions === 'down') return 'demand fell, if search volume fell too';
    return 'mixed: split it further by page group, country or query class';
  }
  if (clicks === 'flat' && positions === 'up' && impressions === 'up') return 'reward loss hidden under better rankings';
  return clicks === 'up' ? 'no loss: clicks rose' : 'no loss: clicks held';
}

// ---------- compare ----------

function readList(file) {
  return new Set(readFileSync(file, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
}

function filterRows(rows, args) {
  const queries = args.queries ? new Set([...readList(args.queries)].map((q) => q.toLowerCase())) : null;
  const pages = args.pages ? readList(args.pages) : null;
  return rows.filter(
    (r) =>
      (!queries || queries.has(r.query)) &&
      (!pages || pages.has(r.page)) &&
      (!args.pageContains.length || args.pageContains.some((t) => r.page?.includes(t))),
  );
}

function side(data, rows, filtered) {
  const useTotals = !filtered && data.totals;
  return {
    clicks: useTotals ? num(data.totals.clicks) : sum(rows, 'clicks'),
    impressions: useTotals ? num(data.totals.impressions) : sum(rows, 'impressions'),
    fromTotals: Boolean(useTotals),
    queries: byQuery(rows),
  };
}

function compareGroup(b, a) {
  const clicks = direction(b.clicks, a.clicks);
  const impressions = direction(b.impressions, a.impressions);
  const move = sameQueryMove(b.queries, a.queries);
  const positions = positionDirection(move);
  return {
    before: { clicks: b.clicks, impressions: b.impressions, ctr: ctrOf(b.clicks, b.impressions), bands: bands(b.queries), fromTotals: b.fromTotals },
    after: { clicks: a.clicks, impressions: a.impressions, ctr: ctrOf(a.clicks, a.impressions), bands: bands(a.queries), fromTotals: a.fromTotals },
    clicks,
    impressions,
    positions,
    sameQueryMove: move,
    reading: !b.impressions ? 'new: not shown in the before period' : !a.impressions ? 'gone: not shown in the after period' : classify(clicks, impressions, positions),
  };
}

async function runCompare(args) {
  let before;
  let after;
  if (args.project) {
    const dims = { dimensions: ['page', 'query'] };
    const [b, a] = await Promise.all([
      apiQuery(args, { ...dims, startDate: dayRange(args.before).start, endDate: dayRange(args.before).end }),
      apiQuery(args, { ...dims, startDate: dayRange(args.after).start, endDate: dayRange(args.after).end }),
    ]);
    before = describe(b, `SEOmator API, project ${args.project}`);
    after = describe(a, `SEOmator API, project ${args.project}`);
  } else {
    if (!args.before || !args.after) fail(`compare needs --before and --after\n\n${USAGE}`);
    before = describe(readSaved(args.before), args.before);
    after = describe(readSaved(args.after), args.after);
  }
  if (!before.rows.some((r) => r.query) || !after.rows.some((r) => r.query)) fail('both periods need rows with a query', 1);
  const filtered = Boolean(args.queries || args.pages || args.pageContains.length);
  const bRows = filterRows(before.rows, args);
  const aRows = filterRows(after.rows, args);
  const whole = compareGroup(side(before, bRows, filtered), side(after, aRows, filtered));

  const broken = [before.period, after.period].some((p) => overlaps(p, LOGGING_BREAK));
  if (broken) whole.reading = 'not classed: a period sits in the 2025-05-13 to 2026-04-27 logging error; read clicks only';

  const pages = [];
  if (bRows.some((r) => r.page) || aRows.some((r) => r.page)) {
    const urls = new Set([...bRows, ...aRows].map((r) => r.page).filter(Boolean));
    for (const url of urls) {
      const br = bRows.filter((r) => r.page === url);
      const ar = aRows.filter((r) => r.page === url);
      const g = compareGroup(side(before, br, true), side(after, ar, true));
      if (broken) g.reading = 'not classed (logging error)';
      pages.push({ page: url, change: g.after.clicks - g.before.clicks, ...g });
    }
  }
  const losers = pages.filter((p) => p.change < 0).sort((x, y) => x.change - y.change);
  const gainers = pages.filter((p) => p.change > 0).sort((x, y) => y.change - x.change);

  const lines = ['# Search Console comparison', ''];
  lines.push(`- Before: ${before.period ? `${before.period.start} to ${before.period.end} (${days(before.period)} days)` : 'dates not in the file'}; after: ${after.period ? `${after.period.start} to ${after.period.end} (${days(after.period)} days)` : 'dates not in the file'} (Pacific time)`);
  if (before.period && after.period && days(before.period) !== days(after.period)) lines.push('- **The two periods differ in length: compare like windows of whole weeks.**');
  lines.push(`- Source: ${before.source === after.source ? before.source : `${before.source} and ${after.source}`}; country: ${after.country ?? args.country}; searches: ${after.branded?.value ?? (args.project ? args.branded : 'as in the files')}`);
  if (after.branded?.available === false || before.branded?.available === false) lines.push('- **Google gives no brand split for at least one period: brand searches may be mixed in.**');
  if (filtered) lines.push(`- Kept: ${[args.queries && `the queries in ${args.queries}`, args.pages && `the pages in ${args.pages}`, args.pageContains.length && `pages containing ${args.pageContains.join(' or ')}`].filter(Boolean).join('; ')}. Totals are the sum of these rows.`);
  else lines.push(`- Clicks and impressions are ${whole.before.fromTotals && whole.after.fromTotals ? "the property's totals" : 'the sum of named-query rows, which leave out anonymized searches'}.`);
  if (before.truncated || after.truncated) lines.push('- **A period was cut at its row limit: low-click queries are missing from the counts.**');
  if (broken) lines.push('- **Google misreported impressions, CTR and position from 2025-05-13 to 2026-04-27. Only clicks compare.**');
  lines.push('', '## The counts', '', '| | Before | After |', '|---|---:|---:|');
  lines.push(`| Clicks | ${int(whole.before.clicks)} | ${int(whole.after.clicks)} |`);
  if (!broken) {
    lines.push(`| Impressions | ${int(whole.before.impressions)} | ${int(whole.after.impressions)} |`);
    for (const band of ['1-3', '4-10', '11-20']) lines.push(`| Queries at positions ${band} | ${int(whole.before.bands[band])} | ${int(whole.after.bands[band])} |`);
    lines.push(`| CTR | ${pct(whole.before.ctr, 2)} | ${pct(whole.after.ctr, 2)} |`);
  }
  lines.push('');
  if (!broken) {
    const m = whole.sameQueryMove;
    lines.push(`Same queries: the median move of the before period's ${m.read} top queries by clicks is ${fmtMove(m.median)}${m.gone ? `; ${m.gone} of them no longer show` : ''}.`);
    lines.push(`Clicks ${whole.clicks}, impressions ${whole.impressions}, positions ${whole.positions} (a count moves at ${MOVE * 100}%, a position at ${POSITION_MOVE} place).`, '');
  }
  lines.push(`**Reading: ${whole.reading}.**`, '');
  if (pages.length) {
    lines.push(`## Pages that lost clicks (${losers.length})`, '');
    pageTable(lines, losers.slice(0, 15), broken);
    lines.push('', `## Pages that gained clicks (${gainers.length})`, '');
    pageTable(lines, gainers.slice(0, 5), broken);
    lines.push('', `Net: ${signed(whole.after.clicks - whole.before.clicks)} clicks. Losses: ${signed(losers.reduce((s, p) => s + p.change, 0))}; gains: ${signed(gainers.reduce((s, p) => s + p.change, 0))}.`);
  }
  console.log(lines.join('\n'));
  if (args.json) writeFileSync(args.json, JSON.stringify({ version: VERSION, before: before.period, after: after.period, loggingBreak: broken, whole: strip(whole), losers: losers.map(strip), gainers: gainers.map(strip) }, null, 2));
}

function pageTable(lines, rows, broken) {
  if (!rows.length) { lines.push('None.'); return; }
  lines.push(broken ? '| Page | Clicks |' : '| Page | Clicks | Impressions | Same-query move | Reading |');
  lines.push(broken ? '|---|---:|' : '|---|---:|---:|---:|---|');
  for (const p of rows) {
    const clicks = `${int(p.before.clicks)} → ${int(p.after.clicks)}`;
    lines.push(broken ? `| ${cell(p.page)} | ${clicks} |` : `| ${cell(p.page)} | ${clicks} | ${int(p.before.impressions)} → ${int(p.after.impressions)} | ${fmtMove(p.sameQueryMove.median)} | ${p.reading} |`);
  }
}

// ---------- striking ----------

async function runStriking(args) {
  let data;
  if (args.project) {
    const end = args.end ?? pacificDay(-3);
    const start = args.start ?? (() => { const d = new Date(`${end}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - 89); return d.toISOString().slice(0, 10); })();
    data = describe(await apiQuery(args, { dimensions: ['query', 'page'], startDate: start, endDate: end }), `SEOmator API, project ${args.project}`);
  } else {
    if (!args.gsc) fail(`striking needs --gsc or --project\n\n${USAGE}`);
    data = describe(readSaved(args.gsc), args.gsc);
  }
  const rows = data.rows.filter((r) => r.query);
  if (!rows.length) fail('no rows with a query', 1);

  const pagesPerQuery = new Map();
  for (const r of rows) {
    const list = pagesPerQuery.get(r.query) ?? [];
    list.push(r);
    pagesPerQuery.set(r.query, list);
  }
  const competing = [...pagesPerQuery]
    .map(([query, rs]) => {
      const total = sum(rs, 'impressions');
      const real = rs.filter((r) => r.page && r.impressions >= 0.1 * total);
      return { query, impressions: total, pages: real.sort((a, b) => b.impressions - a.impressions).map((r) => ({ page: r.page, impressions: r.impressions, position: r.position })) };
    })
    .filter((q) => q.pages.length >= 2 && q.impressions >= args.minImpressions)
    .sort((a, b) => b.impressions - a.impressions);

  const near = rows
    .filter((r) => r.impressions >= args.minImpressions && r.position >= 3.5 && r.position < 20.5)
    .map((r) => {
      const ctr = ctrOf(r.clicks, r.impressions);
      let work;
      if (r.position < 10.5 && ctr !== null && ctr <= AI_SHAPED_CTR) work = 'leave: AI-answer shaped (CTR 0.1% or less on page one)';
      else if (r.position < 7.5) work = 'title, description, opening answer: first';
      else if (r.position < 10.5) work = 'title, description, opening answer';
      else work = 'body: the page itself, not the title';
      return { ...r, ctr, work };
    })
    .sort((a, b) => b.impressions - a.impressions);

  const lines = ['# Queries close to page one', ''];
  lines.push(`- Source: ${data.source}; period: ${data.period ? `${data.period.start} to ${data.period.end} (Pacific time)` : 'as in the file'}; country: ${data.country ?? args.country}; searches: ${data.branded?.value ?? 'as in the file'}`);
  lines.push(`- Rows read: ${int(rows.length)}${data.truncated ? ' (cut at the row limit; the long tail is missing)' : ''}; kept: positions 4 to 20 with at least ${int(args.minImpressions)} impressions`, '');
  lines.push('| Query | Page | Position | Impressions | Clicks | CTR | Work |', '|---|---|---:|---:|---:|---:|---|');
  for (const r of near.slice(0, 50)) lines.push(`| ${cell(r.query)} | ${cell(r.page ?? '')} | ${r.position.toFixed(1)} | ${int(r.impressions)} | ${int(r.clicks)} | ${pct(r.ctr, 2)} | ${r.work} |`);
  if (near.length > 50) lines.push('', `${near.length - 50} more in the JSON.`);
  if (!near.length) lines.push('| none | | | | | | |');
  lines.push('', `## One query, two or more pages (${competing.length})`, '');
  if (!competing.length) lines.push('None with each page holding 10% or more of the query\'s impressions.');
  for (const q of competing.slice(0, 20)) lines.push(`- **${q.query}** (${int(q.impressions)} impressions): ${q.pages.map((p) => `${p.page} at ${p.position.toFixed(1)} (${int(p.impressions)})`).join('; ')}`);
  console.log(lines.join('\n'));
  if (args.json) writeFileSync(args.json, JSON.stringify({ version: VERSION, period: data.period, near, competing }, null, 2));
}

// ---------- share ----------

async function runShare(args) {
  let pages;
  let queries;
  if (args.project) {
    const end = args.end ?? pacificDay(-3);
    const start = args.start ?? (() => { const d = new Date(`${end}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - 90); return d.toISOString().slice(0, 10); })();
    const [p, q] = await Promise.all([
      apiQuery({ ...args, branded: 'all' }, { dimensions: ['page'], startDate: start, endDate: end }),
      apiQuery({ ...args, branded: 'all' }, { dimensions: ['query'], startDate: start, endDate: end }),
    ]);
    pages = describe(p, `SEOmator API, project ${args.project}`);
    queries = describe(q, `SEOmator API, project ${args.project}`);
  } else {
    if (!args.pages || !args.queries) fail(`share needs --pages and --queries files, or --project\n\n${USAGE}`);
    pages = describe(readSaved(args.pages), args.pages);
    queries = describe(readSaved(args.queries), args.queries);
  }
  const total = pages.totals ? num(pages.totals.clicks) : sum(pages.rows, 'clicks');
  const topShare = (rows, n) => (total ? sum([...rows].sort((a, b) => b.clicks - a.clicks).slice(0, n), 'clicks') / total : null);
  const shown = pages.rows.filter((r) => r.page && r.impressions > 0);
  const noClick = shown.filter((r) => r.clicks === 0);
  const result = {
    period: pages.period,
    clicks: total,
    topPage: topShare(pages.rows, 1),
    top5Pages: topShare(pages.rows, 5),
    topQuery: topShare(queries.rows, 1),
    top10Queries: topShare(queries.rows, 10),
    pagesShown: shown.length,
    pagesWithNoClick: noClick.length,
    truncated: pages.truncated || queries.truncated,
  };
  const lines = ['# Where the clicks come from', ''];
  lines.push(`- Period: ${pages.period ? `${pages.period.start} to ${pages.period.end} (Pacific time)` : 'as in the files'}; country: ${pages.country ?? args.country}; all searches, brand included`);
  lines.push(`- Clicks: ${int(total)} (${pages.totals ? "the property's total" : 'the sum of page rows'})`);
  if (result.truncated) lines.push('- **A list was cut at its row limit: the page counts below are a floor.**');
  lines.push('', '| Measure | Share of clicks |', '|---|---:|');
  lines.push(`| Top page | ${pct(result.topPage)} |`, `| Top 5 pages | ${pct(result.top5Pages)} |`, `| Top query | ${pct(result.topQuery)} |`, `| Top 10 queries | ${pct(result.top10Queries)} |`);
  lines.push('', `Pages shown at least once: ${int(result.pagesShown)}; of them with no click: ${int(result.pagesWithNoClick)}.`);
  lines.push('Query shares are of all clicks; anonymized searches belong to no query, so they never add up to 100%.');
  console.log(lines.join('\n'));
  if (args.json) writeFileSync(args.json, JSON.stringify({ version: VERSION, ...result }, null, 2));
}

// ---------- formatting ----------

const pct = (x, digits = 1) => (x === null || x === undefined ? 'n/a' : `${(x * 100).toFixed(digits)}%`);
const int = (x) => Math.round(x).toLocaleString('en-US');
const signed = (x) => `${x > 0 ? '+' : ''}${int(x)}`;
const cell = (s) => String(s ?? '').replace(/\|/g, '\\|');
const fmtMove = (m) => (m === null || Number.isNaN(m) ? 'n/a' : m === Infinity ? 'gone' : `${m > 0 ? '+' : ''}${m.toFixed(1)} places${m > 0 ? ' (worse)' : m < 0 ? ' (better)' : ''}`);
const strip = (g) => ({ ...g, sameQueryMove: { ...g.sameQueryMove, median: g.sameQueryMove.median === Infinity ? 'gone' : g.sameQueryMove.median } });

const args = parseArgs(process.argv.slice(2));
if (args.command === 'compare') await runCompare(args);
else if (args.command === 'striking') await runStriking(args);
else await runShare(args);
