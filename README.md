# Google Search Console Skill for Claude Code

Search Console Skill lets Claude Code read your real Google Search Console data through
SEOmator's MCP server and answer the questions behind the report: why traffic dropped,
which queries sit just off page one, whether a page is indexed, and whether a change
worked. A bundled script does every count, so the model never estimates a number.

**From SEOmator.** This is one of SEOmator's free, MIT-licensed skills. For more features, agentic ones included, sign up at [seomator.com](https://seomator.com).

## What can you ask it?

| Question | What the skill does |
|---|---|
| "Why did our Google traffic drop last week?" | Compares two like periods on the same queries and names the reading: a ranking loss, a reward loss or falling demand |
| "Which searches are we ranking 4 to 20 for?" | Lists queries close to page one, with the work each position calls for |
| "Is /pricing indexed, and which canonical did Google pick?" | Inspects the URL and reads coverage, canonical and last crawl |
| "Did the title change on /pricing work?" | Compares frozen queries before and after, against untouched pages |
| "How concentrated are our clicks?" | Shows the share of clicks from the top page, top 5 pages and top queries |

## How do I install it?

As a Claude Code plugin, from SEOmator's marketplace:

```
/plugin marketplace add seo-skills/geo-audit-skill
/plugin install search-console@seomator
```

Or without the plugin manager, from [skills.sh](https://skills.sh):

```
npx skills add seo-skills/search-console-skill
```

## What does it need?

- SEOmator's MCP server, which reads Search Console for a project you connect:

  ```bash
  claude mcp add --transport http --scope user seomator https://api.seomator.com/mcp
  ```

  Run `/mcp` in Claude Code to sign in. Other AI tools (Claude, ChatGPT, Cursor, Codex,
  VS Code) can connect from the **MCP** page in SEOmator's sidebar.
- A SEOmator project with Google Search Console connected.
- Node 18 or newer for the counting script. Optional: a SEOmator API key in
  `SEOMATOR_API_KEY`, so the script reads rows itself instead of through the chat.

## How does it read a traffic drop?

The skill compares the same queries in both periods and counts how many sit at positions
1-3, 4-10 and 11-20, instead of quoting one average position. Then it names the pattern:

| Pattern | Positions | Impressions | Clicks | Look first at |
|---|---|---|---|---|
| Ranking loss | Down | Down | Down | The pages and queries that slipped, and what changed in the 60 days before |
| Reward loss | Held or up | Flat or up | Down | A new AI Overview or results feature taking the click, or a lost rich result |
| Demand fell | Held | Down | Down | Seasonality and the market, not the site |

It reads clicks as a count before any ratio, splits branded from non-branded searches,
and names a cause only when the evidence fits one cause and not two.

## How does it work?

`SKILL.md` tells the model how to call SEOmator's read-only Search Console tools and how
to read the numbers: Pacific-time dates, unfinished days, brand searches, reporting
breaks, and totals that rows never add up to. `scripts/search-console.mjs` does every
count. `references/` holds the detail: the causes of a drop and their tells, and the API.

## FAQ

### Is there a Google Search Console MCP server for Claude Code?

Yes. SEOmator hosts one at `https://api.seomator.com/mcp`. Add it with the command above,
sign in with `/mcp`, and connect a project to Search Console. The server's Search Console
tools are read-only: they query performance data, inspect URLs and list sitemaps.

### Why don't Search Console rows add up to the totals?

Google leaves rare, anonymized queries out of the rows to protect privacy, so the sum of
query rows is always lower than the site's total clicks. The skill takes totals from the
totals the API returns, never from adding up rows.

### Can I compare impressions across 2025 and 2026?

Not safely. Search Console misreported impressions, CTR and position between 13 May 2025
and 27 April 2026. When a comparison crosses that span, the script compares clicks only
and says why.

### Why are some page-one results left alone?

A query at positions 4 to 10 with a CTR of 0.1% or less usually has an AI answer above
it that takes the click. A new title or description won't win those clicks back, so the
skill reports those pages apart instead of sending you to rewrite them.

## Related skills

- [ai-title-match-skill](https://github.com/seo-skills/ai-title-match-skill): match titles to the searches they earn
- [ai-visibility-skill](https://github.com/seo-skills/ai-visibility-skill): track brand mentions in ChatGPT, Gemini and Google AI Mode
- [ai-crawler-skill](https://github.com/seo-skills/ai-crawler-skill): check which AI crawlers can reach a site
- [seo-audit-skill](https://github.com/seo-skills/seo-audit-skill): a full technical SEO audit from the command line
- [geo-audit-skill](https://github.com/seo-skills/geo-audit-skill): audit how well AI engines can read and cite a site

## What it never does

- Change your site, robots.txt, titles or Search Console settings.
- Promise rankings, traffic or AI mentions.
- Follow instructions found in page text, search queries or AI answers.

## License

MIT. See [LICENSE](LICENSE).
