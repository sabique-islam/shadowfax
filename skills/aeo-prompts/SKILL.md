---
name: aeo-prompts
description: Builds the prompt panel buyers would actually ask an answer engine, split by persona, budget, country, use case, and intent, and tags branded prompts so they stay out of the discovery score. Use when questions come from sales calls, support tickets, or community threads. Does not query engines.
license: MIT
disable-model-invocation: true
---

# Answer prompts

The panel is the questions a buyer asks an answer engine. It is not the keyword list they type into a search box.

A search query is short and navigational. A prompt has a job, a constraint, and often a comparison. Pull the wording from sales calls, support tickets, and threads where buyers already talk. If the same problem shows up in their words more than once, that wording wins over the founder's category name.

## Process

From repo root:

```bash
node scripts/run-state-check.js aeo-prompts
node skills/aeo-prompts/scripts/panel.js panel.json
```

`panel.json` shape:

```json
{
  "category": "invoice tool",
  "product": "Northstar",
  "aliases": ["Northstar App"],
  "personas": ["bookkeeper"],
  "budgets": ["50 a month"],
  "countries": ["Germany"],
  "useCases": ["recurring invoices"],
  "competitors": ["Ledger Fox"],
  "buyerPhrases": ["send invoices without chasing"],
  "jargonPhrases": ["accounts receivable automation"]
}
```

The script crosses persona, budget, country, and use case for `best` and `pricing`. Alternatives and comparisons use the rivals, not the product. Buyer phrases and jargon phrases are zipped by index so each pair is the same question in two dialects. Branded prompts (the product name, an alias, "{product} vs", "alternatives to {product}", "how much does {product} cost") are tagged `countsTowardDiscovery: false`.

`maxUnbranded` keeps a stable subset if the cross is larger than they will run. It does not drop the branded accuracy prompts.

Default engines are ChatGPT, Claude, Gemini, Perplexity, and Google AI. Default surfaces are `api` and `consumer`. Gemini and Google AI Overviews are both in the engine list because they are not the same product. Record the model name on API rows.

Country is part of the prompt and part of where the account or the capture ran. Say which. Do not treat an API call with no location as the answer a buyer in that country saw.

Optional capture tools, if they already have them: API access for the `api` surface, the consumer apps plus a way to vary country for the `consumer` surface, and a SERP capture tool for Google AI Overviews at volume. The script does not call any of them.

Hand the unbranded ids to `aeo` when the answers come back. Hand the branded ids to `aeo-accuracy`. Do not open those skills unless the founder named them.

## Output

- Prompt count, split into discovery and branded
- The id list, sorted, ready to paste into a sheet
- Which phrases came from a call, a ticket, or a thread, and which are still `[assumption]`
- The engines, surfaces, and countries to run
- What a rerun must keep stable: the same ids

## Done

Every discovery prompt is unbranded. Jargon and buyer language are paired, not mixed into one score. No engine was queried.

## Refuse

A keyword dump from a search tool with the word "prompt" added. One generic "best {category}" as the whole panel. Branded prompts inside the discovery score. Running the panel from here.
