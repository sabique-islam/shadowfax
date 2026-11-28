---
name: aeo-accuracy
description: Checks branded answer-engine replies against a product-truth file for wrong prices, invented features, a drifted description, and confusion with another company. Use when a branded prompt comes back with facts. Does not query engines or rewrite the homepage.
license: MIT
disable-model-invocation: true
---

# Answer accuracy

Branded prompts are out of the discovery score. They are how you catch a wrong price, a feature you do not have, and a second company with a similar name.

The truth file is the founder's, not a guess from the homepage draft. If product truth in run-state disagrees with the file, stop and name the conflict.

## Process

From repo root:

```bash
node scripts/run-state-check.js aeo-accuracy
node skills/aeo-accuracy/scripts/fact-check.js check.json
```

Shape and field rules: [references/truth.md](references/truth.md).

```json
{
  "truth": {
    "name": "Northstar",
    "description": "Sends recurring invoices and exports a tax-ready file.",
    "plans": [{ "name": "Solo", "price": 12, "currency": "USD", "limits": { "invoices": 50 } }],
    "features": ["recurring invoices"],
    "notFeatures": ["payroll"],
    "confusedWith": [{ "name": "Northstar Analytics" }]
  },
  "answers": [{ "id": "a1", "text": "..." }],
  "profiles": [{ "source": "review-profile", "description": "..." }]
}
```

The script flags a price that does not match a plan, a denied feature stated as included, another company's name in the answer, and a profile description that barely overlaps the truth description. It does not decide that a vague adjective is a lie. `strictFeatures` also flags "includes X" when X is not in the feature list. Leave it off unless they asked for that pass.

Same description, in the founder's words, belongs on the homepage, the docs, the review profiles, and the in-product about line. Where those texts disagree, the finding is `description-drift`. Fix the outdated profile. Do not invent a new slogan to force a match.

When a claim is wrong, the next question is which page taught the model. That trace is `aeo-sources`. Do not open it unless they named it. Positioning's lead sentence is a different job. Do not open `positioning` to paper over a wrong price.

## Output

- Findings, each with kind, answer id, and the sentence
- Profiles that drifted, with the overlap the script computed
- The truth field that should have won
- What the founder should correct, on their site or by asking the other site's owner

## Done

Every finding points at a sentence and a truth field. No price or feature was filled in from memory. No engine was queried.

## Refuse

A brand-voice rewrite. A finding with no sentence. Treating a discovery-score prompt as this check. Emailing a review site from here.
