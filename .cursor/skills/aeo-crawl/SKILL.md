---
name: aeo-crawl
description: Checks robots.txt, edge blocks, server logs, saved HTML, canonicals, dead URLs, and llms.txt for answer-engine crawlers. Use when the founder has a robots file, a log extract, or saved HTML and wants to know what an AI crawler can read. Does not crawl the site or edit robots.txt.
license: MIT
disable-model-invocation: true
---

# Answer crawl

A page the crawler cannot fetch, or cannot read without JavaScript, cannot be cited. Training opt-out, search inclusion, and a user-triggered fetch are three different switches. Blocking the wrong token does not do what the founder meant.

Token notes: [references/crawlers.md](references/crawlers.md). The script's catalog is the list. The note explains the result.

## Process

From repo root:

```bash
node scripts/run-state-check.js aeo-crawl
node skills/aeo-crawl/scripts/robots.js robots.json
node skills/aeo-crawl/scripts/logs.js logs.json
node skills/aeo-crawl/scripts/page-signals.js page.json
```

`robots.json` is `{ "robots": "<file text>", "paths": ["/pricing"], "privatePaths": ["/admin"], "edgeBlocks": [{ "token": "GPTBot", "path": "/pricing", "status": 403, "source": "cloudflare" }] }`. Empty `tokens` checks the whole catalog. The matcher is longest path, allow wins a tie, and a named group replaces `*` instead of inheriting it.

Read `searchVisibilityRisk` before anything else. It is true when a search or search-index token that honors the file is blocked on `/`, `/pricing`, or `/docs`, in the file or at the edge. A GPTBot disallow is not that risk. `Google-Extended` is not that risk: it does not remove a site from Google Search, AI Overviews, or AI Mode. Those follow Googlebot, snippet rules, and the Search Console generative-AI setting.

`privatePathsOpen` means a bot with its own group can read a path that `*` disallows. robots.txt is not a login.

ChatGPT-User, Perplexity-User, Google-Agent, Meta-ExternalFetcher, and Amzn-User may ignore the file. `practical: not-enforced` means the line in the file is not a control. An edge rule is.

`logs.json` is `{ "lines": [ { "ua", "path", "status" } ] }` or combined log lines. Hits are counts by token, status, and path. A user-agent string can be spoofed. Where a vendor publishes source addresses, match those too. This script does not download the ranges.

`page.json` takes saved `html`, optional `phrases` that must be readable without JavaScript, optional `llms` text, and optional `urls` with status codes from a crawl export. Phrases only inside a script are invisible to crawlers that do not run JavaScript. Phrases only inside `noscript` are a weak substitute. A relative or duplicate canonical, a `noindex`, and a status of 400 or higher are reported. The script does not fetch them.

`llms.txt` needs an H1 and, when it links somewhere, a real destination. Google Search does not use this file for ranking or for AI Overviews. Keep it for coding agents and other clients that fetch it on purpose. A valid file is not a citation.

Pricing and plan limits have to be in the static HTML, not only in a script, a screenshot, or a JSON blob the template hydrates. The same rule covers feature limits.

Screaming Frog, Search Console, and Bing Webmaster Tools are useful when the founder already has the export. The scripts read the export. They do not log into those products.

Fixing the file, the firewall, the canonical, or the template is an engineer. Draft the change. Do not apply it from here. After it ships, rerun the same checks, then rerun the prompt ids in `aeo`.

## Output

- Tokens with a search-visibility risk, and the path
- Tokens whose file rule is not enforced
- Private paths a named group left open
- Log hits by token and status
- Phrases that are script-only, noscript-only, or missing
- Canonical, noindex, and dead URL findings
- Whether `llms.txt` parsed, and that this is not a ranking result

## Done

Each finding is a file, a log line, or a saved page. Training blocks and search blocks are not treated as the same switch. Nothing was crawled or edited from here.

## Refuse

A robots.txt written from memory and presented as theirs. Claiming a disallow removed the site from AI Overviews when the token was `Google-Extended`. Fetching the live site, the vendor address lists, or a firewall API. Editing DNS, the firewall, or the robots file.
