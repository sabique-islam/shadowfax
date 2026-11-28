# How a reading is scored

One reading is one prompt, one engine, one surface, one country. A second engine is a second reading. An API answer and the consumer app are different readings even when the prompt id matches. Do not average them into the headline. If both surfaces exist, quote each surface. The `all` group is the mix, and the report says so.

Branded prompts are excluded from every discovery rate. They are for `aeo-accuracy`. A prompt is branded when it names the product or an alias, including "alternatives to {product}" and "{product} vs {rival}".

Three facts stay separate:

- **Mention.** The name or alias appears in the answer. A mention can be a warning, a rejection, or a passing reference.
- **Citation.** A saved URL's host is the brand's domain or a subdomain of it. A citation is not a recommendation. An owned URL can be cited while a rival is the one recommended.
- **Recommendation.** The answer names the brand as a choice: a numbered or bulleted pick, or a sentence that says to use it. Text before the first "not", "avoid", "skip", "without", or "except" is the part that counts. Rank is 1 for the earliest recommendation. No recommendation means rank is empty, even if the name appeared.

Share of voice is the recommendation presence share: readings where this brand is recommended, divided by readings where anyone is recommended. Zero-recommendation readings stay in their own count. They are not given to the leader, and they are not dropped from the panel.

Mention rate and citation rate use all unbranded readings as the denominator. They are not share of voice.

Weighted share uses `1 / rank` on the readings where the brand was recommended, divided by the same sum for every brand. It is a tie-break for "we showed up, but last." It does not replace presence share.

The same prompt id, engine, surface, and country kept twice is a duplicate. The first row stays. The key is listed under `droppedDuplicates`. Compare two runs with `diff-runs.js` instead of pasting both into one file.

A labeled recommendation list, when the founder marked one, replaces the parser's guess. Mentions and citations still come from the text. Names on a pick line that are not in the brand list are candidates, not confirmed rivals, until they repeat.

`citations.js` is a different input: a count export with a url column. It does not see mentions or recommendations. Do not invent the missing layers.
