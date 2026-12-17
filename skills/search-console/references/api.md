# API and saved files

Detail for the [search-console skill](../SKILL.md): how the script reads Search Console
without the chat, and the file shape it accepts.

## SEOmator's REST API

The MCP tool `query_search_console` and the REST endpoint take the same body. An
organization API key with read access is enough.

```bash
curl -s https://api.seomator.com/v1/projects/$PROJECT_ID/search-console/query \
  -H "x-api-key: $SEOMATOR_API_KEY" -H 'content-type: application/json' \
  -d '{"dimensions":["page","query"],"branded":"non_branded","country":"all","startDate":"2026-11-10","endDate":"2026-12-07","limit":1000}'
```

- `startDate` and `endDate` are Pacific dates. Without them the window is the last 28
  final days, ending 3 days ago.
- `limit` is at most 1,000 rows a page, most clicks first. Pass `nextCursor` back as
  `cursor` for the next page. The script pages through on its own, up to `--max-rows`.
- `compare: "previous"` or `"year"` adds each row's values from the period before, or the
  same days a year earlier, as `previous`.

## Saved files

A saved response is the tool's answer, written whole:

```json
{
  "period": { "start": "2026-11-10", "end": "2026-12-07" },
  "branded": { "value": "non_branded", "available": true },
  "totals": { "clicks": 1200, "impressions": 54000, "ctr": 0.022, "position": 14.1 },
  "rows": [{ "query": "seo audit", "page": "https://example.com/audit", "clicks": 40, "impressions": 900, "ctr": 0.044, "position": 6.2 }],
  "nextCursor": null
}
```

Keep `period` and `totals`: the script reads the dates to check reporting breaks, and the
totals for the site's figures. A response cut at 1,000 rows leaves out low-click queries;
the script says so when `nextCursor` is set.
