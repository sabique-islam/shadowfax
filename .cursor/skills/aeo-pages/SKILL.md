---
name: aeo-pages
description: Drafts the page that answers a real buyer prompt, an honest comparison, an original benchmark, or a fix for a page that was cited without recommending the product. Use when the channel bet is answer-engine pages and the prompt id already exists. Does not publish.
license: MIT
disable-model-invocation: true
---

# Answer pages

Write the page the prompt was already asking for. A new URL with no prompt behind it is a guess.

The prompt id comes from `aeo-prompts` or from a scored run. The claims come from the product-truth file. A comparison names the rival and the job, and it says who should not pick us. A benchmark uses numbers the founder measured and stored in `data`. A correction is only for a page that was cited while the product was not recommended.

## Process

From repo root:

```bash
node scripts/run-state-check.js aeo-pages
node skills/aeo-pages/scripts/brief.js brief.json
node skills/content/scripts/gate.js draft.json
node skills/write/scripts/lint.js analyze draft.md
```

The brief has to pass before the draft exists. On failure, fix the brief once. Do not write the page around a missing truth id.

```json
{
  "type": "comparison",
  "questionId": "p0007",
  "question": "Ledger Fox vs Paperline for recurring invoices?",
  "truthIds": ["plan-solo"],
  "competitors": ["Ledger Fox"],
  "claims": [{ "text": "Solo is 12 a month and stops at 50 invoices.", "truthId": "plan-solo" }]
}
```

`type` is `question`, `comparison`, `benchmark`, or `correction`. Comparison requires a rival. Benchmark requires `data.rows`, and every number in a claim has to appear in `data`. Correction requires `citedUrl` and `weWereRecommended: false`.

Then apply `skills/write`. The brief is a strategy choice. Run `skills/review` on it before the draft is treated as the one to publish. The content gate still applies: a TL;DR label, no banned term from the positioning refuse list, and code blocks carrying the docs marker that gate already requires. Pull snippets from the docs in this session. Do not invent APIs.

The page itself:

1. Title in the buyer's words, close to the prompt. Not a category slogan.
2. The answer in the first screen, in static HTML. Price, limits, and who it is for have to be readable without JavaScript.
3. A comparison table only if every cell is a truth-file field or a quoted line from the rival's own page, dated. Unknown stays unknown.
4. A benchmark states the task, the date, the fixture, and the result from `data`. No rounded marketing number that is not in `data`.
5. Original research is a method and a result the founder ran. Do not invent a survey.

Updating a stale price, feature, or integration is the same brief with the old sentence quoted and the truth field named. Do not leave the old number in a second heading, a FAQ, or a script blob.

Where it goes: the URL they will publish, unlisted until they do. What to watch: the same prompt ids, cited or not, recommended or not, on the next rerun. Rank in a search console is a separate column.

## Output

- Brief JSON and the gate result
- Paste-ready draft
- Prompt ids this page is allowed to affect
- The truth fields used

## Done

The brief passed, the draft passed the content gate and `write`, and every claim has a truth id or a row in `data`. The page was not published.

## Refuse

A page with no prompt id. A benchmark whose numbers are not in `data`. A comparison that hides the case where the rival is the better fit. A correction brief for a prompt the product already won. Publishing.
