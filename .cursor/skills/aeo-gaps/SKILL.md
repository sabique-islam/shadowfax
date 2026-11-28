---
name: aeo-gaps
description: Ranks answer-engine gaps by the pipeline they cost, then points at the rerun that checks whether a shipped fix changed the original prompts. Use when scored readings and signup or demo notes exist and the founder needs the next fix. Does not write the page or declare a win without a second run.
license: MIT
disable-model-invocation: true
---

# Answer gaps

A missing recommendation is not automatically the next fix. The next fix is the gap that shows up next to a lost signup, a lost demo, or repeated support and sales language. A cited page that still does not recommend the product outranks a prompt nobody has asked on a call.

## Process

From repo root:

```bash
node scripts/run-state-check.js aeo-gaps
node skills/aeo-gaps/scripts/prioritize.js gaps.json
```

```json
{
  "gaps": [
    {
      "id": "g1",
      "promptId": "p0003",
      "question": "What is the best invoice tool for a bookkeeper?",
      "intent": "best",
      "ourRecommended": false,
      "ourCited": true,
      "customerSignals": 2,
      "signupLoss": 0,
      "demoLoss": 1
    }
  ]
}
```

`customerSignals` is the count of calls, tickets, or threads that asked this question. `signupLoss` and `demoLoss` are counts the founder recorded, not a model of revenue. A gap we already won (`ourRecommended: true`) is closed. Known cost outranks a cited-but-not-recommended page with no customer signal, which outranks a silent prompt. Intent weights prefer best and alternatives over comparison and pricing. Pass `weights` only to override those defaults. Do not invent a signal to move a row up.

Read the top row. The fix is one of: a crawl block (`aeo-crawl`), a wrong fact (`aeo-accuracy`), a third-party page (`aeo-sources`), or an owned page (`aeo-pages`). Name that skill. Do not open it unless the founder asked for the fix in this turn.

GA4 or PostHog, if they already have it, is where signup and demo counts come from. Paste the counts. A referrer from an answer engine is evidence for `customerSignals` only when they can tie the session to the question. Otherwise leave the signal at the number they can defend.

After the fix ships, rerun the original prompt ids on the same engines, surfaces, and countries. `node skills/aeo/scripts/diff-runs.js` is the before and after. A change in a prompt this page was not meant to affect is noted, not celebrated. No second run means the result is unknown. Write that in **Last observation**.

Then the owner picks the next open row. Repeat when a rival ships or a model version changes. A new panel is `aeo-prompts`, not a quiet edit of the ids in the diff.

## Output

- Ranked ids, with score, tier, and the customer count
- Closed ids
- The single next fix and which skill owns it
- The prompt ids the rerun must include

## Done

The top gap has a customer signal, a citation-without-recommendation, or an explicit "no signal" label. No revenue was invented. No win was claimed without a diff.

## Refuse

A roadmap of twelve pages. Sorting by ego ("we should rank for our category"). Treating a zero-recommendation prompt with no customer signal as urgent. Declaring the rerun a success because one engine changed one word.
