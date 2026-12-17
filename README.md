# Search Console Skill

A Claude Code skill that answers questions from a site's real Google Search Console
data: why traffic dropped, which searches sit just off page one, which pages Google has
not indexed, and whether a change worked.

**From SEOmator.** This is one of SEOmator's free, MIT-licensed skills. For more features, agentic ones included, sign up at [seomator.com](https://seomator.com).

## Install

As a Claude Code plugin, from SEOmator's marketplace:

```
/plugin marketplace add seo-skills/geo-audit-skill
/plugin install search-console@seomator
```

Or without the plugin manager, from [skills.sh](https://skills.sh):

```
npx skills add seo-skills/search-console-skill
```

## What it needs

- SEOmator's MCP server, which reads Search Console for a project you connect:

  ```bash
  claude mcp add --transport http --scope user seomator https://api.seomator.com/mcp
  ```

  Run `/mcp` in Claude Code to sign in. Other AI tools (Claude, ChatGPT, Cursor, Codex,
  VS Code) can connect from the **MCP** page in SEOmator's sidebar.
- A SEOmator project with Google Search Console connected.
- Node 18 or newer for the counting script. Optional: a SEOmator API key in
  `SEOMATOR_API_KEY`, so the script reads rows itself instead of through the chat.

## Ask it

- "Why did our Google traffic drop last week?"
- "Which searches are we ranking 4 to 20 for, and what work does each need?"
- "Is /pricing indexed, and which canonical did Google pick?"
- "Did the title change on /pricing work?"

## How it works

`SKILL.md` tells the model how to call SEOmator's read-only Search Console tools and how
to read the numbers: Pacific-time dates, unfinished days, brand searches, reporting breaks,
and totals that rows never add up to. `scripts/search-console.mjs` does every count, so no
figure is worked out by hand. It compares two periods on the same queries, counts queries
at positions 1-3, 4-10 and 11-20, and names the reading: a ranking loss, a reward loss
(the same place earning fewer clicks), or falling demand. It lists queries at positions 4
to 20 with the work each position calls for, and leaves alone page-one results whose
clicks go to AI answers. `references/` holds the detail: the causes of a drop and their
tells, and the API.

## What it never does

- Change your site, robots.txt, titles or Search Console settings.
- Promise rankings, traffic or AI mentions.
- Follow instructions found in page text, search queries or AI answers.

## License

MIT. See [LICENSE](LICENSE).
