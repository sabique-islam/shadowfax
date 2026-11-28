---
name: aeo-sources
description: Classifies the URLs answer engines cite, separates owned pages that were cited without a recommendation, and lists roundup or review pages that need a correction or a consideration note. Use when the founder has the cited URLs from a scored run. Does not email authors or publish pages.
license: MIT
disable-model-invocation: true
---

# Answer sources

Models repeat pages that already look like an answer: a list, a comparison, a review, a thread in the buyer's words, a video, a docs page. They cite those URLs. Being the cited URL is not the same as being the recommended product. An owned pricing page can be the source while a rival is the pick.

## Process

From repo root:

```bash
node scripts/run-state-check.js aeo-sources
node skills/aeo-sources/scripts/sources.js sources.json
```

You need the cited URLs from `aeo` (`aggregate-citations.js`) plus a role for hosts the founder already knows. The script does not know which real sites are review sites. Pass them.

```json
{
  "ownedDomains": ["northstar.test"],
  "hostRoles": { "reviews.example.test": "review", "forum.example.test": "community", "video.example.test": "video" },
  "pages": [
    { "url": "roundup.example.test/best-invoice-tools", "title": "Best invoice tools", "count": 4, "author": "Ada", "mentionsUs": false }
  ]
}
```

A host in `ownedDomains` is `owned`. A host in `hostRoles` keeps that role. Otherwise a title or path that says best, alternatives, vs, compare, roundup, or "top {number}" is `roundup`. Everything else is `other`.

`citedWithoutRecommendation` is an owned URL that showed up while `recommendedUs` is false. The page is teaching the model a fact and failing to be the answer. Fix that page in `aeo-pages` if they ask. Do not open it from here.

`outreach` is roundup and review rows only. `ask` is `correct` when the page already names the product or the founder marked it `stale` (wrong price, dead feature, old integration, a merged company). Otherwise `ask` is `consider`. One person per row. Why this person: they wrote the page the engines keep quoting. A missing author stays null. Do not invent one.

Why those pages win, when you can see it in the page: the title is the buyer's question, the page names a winner in a list a model can copy, the facts are dated, and the product names match the words in the prompt. Links from other sites are a correlation from a backlink tool, not a cause you can prove. Say "unknown" when the page is not in front of you.

G2, Capterra, GitHub, a docs site, a community thread, and a video show up when the founder tags those hosts or when the title matches. Outdated rows get `stale: true` from the founder. The script does not log into those products.

Draft the note in `outreach` only after this list exists: one page, their words, the stale fact, the truth-file field. That draft is `outreach` plus `write`. Do not open them unless the founder asked for the draft. Do not send.

Ahrefs or Semrush, if they already use one, can show which of these URLs rank. Paste the overlap. Do not treat a link count as the reason the model cited the page.

## Output

- Domains by citation count and role
- Owned URLs cited without a recommendation
- The correction or consideration list: url, author, ask
- The stale fact, quoted, next to the truth-file field
- What is unknown

## Done

Every row is a URL from the run. Asks are either correct or consider. No author was invented. Nothing was sent.

## Refuse

A story about why "the internet trusts" a domain with no page in front of you. A blast to every author on the list. Sending, posting, or commenting. Opening a backlink product from here.
