# Reading a drop

Detail for task 2 of the [search-console skill](../SKILL.md): how to read the counts, which
causes fit which reading, and the shape of the answer.

## The readings

`compare` prints the counts for two like periods and names the reading. Class each section
and each country on its own: a site can hold a ranking loss in one and a reward loss in
another.

| Positions (same queries) | Impressions | Clicks | Reading |
|---|---|---|---|
| Down | Down | Down | **Ranking loss.** The site is shown less. |
| Held or up | Flat or up | Down | **Reward loss.** The same place earns fewer clicks. |
| Up | Up | Flat | **Reward loss hidden under better rankings.** A rankings report shows it as a win. |
| Held | Down | Down | **Demand fell**, if the head queries' search volume fell too. |

- With positions held and clicks down, check the results page of the losing queries in
  the site's country. Name an AI Overview, a featured snippet or another feature only for
  queries where you saw it, and say whether it cites the site. Otherwise call the cause
  inferred and list the check as not seen yet.
- Before naming a reward loss, rule out a lost rich result: `inspect_url` shows the rich
  results Google found on a page today, and the user can read the rich result reports.
- When either period sits in a reporting break, compare clicks only and leave the fall
  unclassed. Class the next fall whose two periods both sit outside it.

## Branded and non-branded

Read them apart at the drop's date.

- Non-branded falls while branded holds: the site's non-branded results. The counts tell a
  ranking loss from a reward loss.
- Both fall together: look first at a technical fault, a measurement fault or falling
  demand.
- Branded falls alone: look first at the brand, the index and demand.

## Causes and their tells

| Cause | Its tell | What confirms it | The response |
|---|---|---|---|
| Measurement | One tool shows the fall and another doesn't; a tracking or connector change on the date | Search Console clicks beside analytics for the same days | Fix the measurement, change nothing else |
| Manual action or security issue | A notice in those reports | The user reads the notice out | Fix it before any other work |
| The site's own change | The drop began with a deploy, a template, robots.txt, noindex, canonical or redirect change | The change history, the live page, `inspect_url` | Roll it back with the owner's approval; recovery follows the recrawl, in days to weeks |
| Core update | The date sits in a confirmed rollout, and positions moved in both directions | The first 7 days after the rollout ended against the week before it began | Rework only large, lasting drops (such as 4 to 29), not small slips (2 to 4). Judge recovery over update cycles, not weeks |
| Site-level reassessment | After a core update, non-branded positions fell in every section at once while branded held | The median same-query move of each section's top queries | Not a single page's fault: list the page sets made mainly to rank and the weak sections, each with a verdict (improve, link to a core page, merge) |
| Spam update | The date sits in a spam rollout | The dashboard, and the site's pages and links | Remove what breaks Google's spam policies; earn new links, since the old benefit doesn't come back |
| Intent moved | The head query fell while its long tail held, or the results now show another kind of page | Today's results page beside an older record | Retarget the page, or build the kind of page that ranks |
| One market lost | Impressions held overall while one country fell | `compare` with one country at a time | That market's results pages and rivals |
| Demand fell | Search volume fell and positions held | The volume history and the same weeks a year earlier | Change nothing, and say so |
| A results feature took the click | Positions held, clicks fell | The results page shows the feature on the losing queries | See below |
| Decay | Single pages bleeding slowly against the same weeks a year earlier | 28-day clicks against a year earlier, and against 13 and 26 weeks earlier | One verdict per page: refresh, expand, merge or prune. None where positions held |

When more than one cause fits, rank them by the evidence for each, say which reading would
overturn the first, and name no single cause on evidence that fits two.

## What a reward loss rules out

More links, more pages on the same intent, technical fixes to a sound site and a disavow
bring back no click that an answer above the results took. Send the work to being named
and cited in those answers (the **ai-visibility** skill) and to converting more of the
visitors who still arrive.

To size it, the script's counts give clicks and impressions per period: the earlier CTR on
the later impressions, less the later clicks, is an estimate of the clicks lost. Give it as
an estimate with its window and assumptions.

## The answer's shape

```
<site> · traffic drop · <month YYYY>

You told us:   "<the user's account, in their words>"
The data says: <whether it held, and the size of the drop>
The drop:      <first day> · <whole site, a section or single pages> · <cliff or slow bleed> · <countries and sections>
The reading:   <ranking loss, reward loss or both, by section>
How sure:      <what the data allows> · <the reading that would overturn it> · <the data that would settle it>

#1 · <the cause of the largest loss>
   The number:  <clicks lost, before and after, with the two periods>
   Check it:    <URL, query or report>
   Next:        <the response>

Leave alone:     <what the reading rules out, such as a disavow or a site-wide rewrite>
Not the problem: <each cause ruled out, with its evidence>
Not seen yet:    <manual actions, security issues and any other access missing>
```

Nothing in it promises a recovery or a date for one.
