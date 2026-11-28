---
name: aeo
description: Scores answer-engine readings into mention, citation, and recommendation, with rank, unbranded share of voice, new names, unanswered questions, cited URLs, and a diff between runs. Use when the founder has pasted answers or a citation export from ChatGPT, Claude, Gemini, Perplexity, or Google AI. Does not query engines or invent counts.
license: MIT
disable-model-invocation: true
---

# AEO

Score the file they have. Mention, citation, and recommendation are three numbers. Share of voice uses recommendations only, and only on unbranded prompts.

Definitions: [references/measurement.md](references/measurement.md). Tools they may already have: [references/stack.md](references/stack.md).

Write **Last observation** only with numbers from the script. A referrer or a Search Console click is a click. Record it as a click.

## Process

From repo root:

```bash
node scripts/run-state-check.js aeo
node skills/aeo/scripts/citations.js export.csv [totalPosts]
node skills/aeo/scripts/parse-answer.js answer.json
node skills/aeo/scripts/share-of-voice.js readings.json
node skills/aeo/scripts/discover-competitors.js readings.json
node skills/aeo/scripts/zero-recommendations.js readings.json
node skills/aeo/scripts/aggregate-citations.js readings.json
node skills/aeo/scripts/diff-runs.js diff.json
```

Run the script that matches the file. Do not run the rest to look busy.

`citations.js` takes a count export. CSV needs `url`, `page`, or `slug`. Long form has `engine` and `citations`. Wide form uses engine names as headers. JSON `{ "rows": [...], "totalPosts": 77 }` is fine. Missing columns: stop. This script cannot see mentions or recommendations.

`parse-answer.js` takes one answer: `{ "promptId", "branded", "engine", "surface", "country", "answer", "citations": [], "brands": [{ "id", "name", "aliases", "domains" }] }`. Optional `labeled` replaces the recommendation guess. Optional `category` and `ignore` keep ordinary words out of the candidate list. `surface` is `api` or `consumer`.

Pipe each parsed answer into `readings` for the four rollup scripts. `share-of-voice.js` needs `us` (the brand id) and `readings`. `diff-runs.js` needs `{ "left": { "id", "readings" }, "right": { "id", "readings" } }`.

If both surfaces are present, quote `discoveryScore.bySurface`. Do not quote `all` as the number. If a country split exists, read those groups before you talk about a global score.

A prompt panel is `aeo-prompts`. Crawl, logs, and pages that need JavaScript are `aeo-crawl`. Wrong prices and invented features are `aeo-accuracy`. Who gets cited, and why, is `aeo-sources`. New pages are `aeo-pages`. Which gap to fix first is `aeo-gaps`. Coding agents are `agent-readiness`. Do not open those unless the founder named them.

## Output

- The script JSON, with branded readings excluded from the discovery score
- Mention rate, citation rate, and recommendation presence share, labeled as three rates
- Rank, when the brand was recommended
- Candidate names that were not in the brand list
- Prompt ids where nobody was recommended
- Cited hosts, from the URLs in the answers
- What changed since the last run, or "no prior run"
- Click numbers they gave, kept in a separate line

## Done

Every rate came from a file they provided. Branded prompts are out of the discovery score. API and consumer answers were not merged into one headline. No engine was queried from here.

## Refuse

An "AEO strategy" with no answers and no export. Invented quotes. Treating a mention or a citation as a recommendation. Treating impressions, referrers, or Search Console clicks as citations. Publishing, submitting URLs, or emailing anyone.
