# Crawler tokens

The checker in `scripts/robots.js` is the list. This note is how to read a result. Vendors rename tokens; rerun the catalog when a log shows a user-agent the list does not know.

Three different jobs get three different tokens. Blocking the training token does not block the search token. A user-triggered fetcher may ignore the file even when the training crawler honors it.

Named groups replace `User-agent: *`. They do not inherit it. A private path that is disallowed only on `*` is open to a bot that has its own group. The report's `privatePathsOpen` list is that mistake. robots.txt is not access control. A login still has to protect private paths.

`searchVisibilityRisk` is true only when a search or search-index token that honors the file is blocked, by the file or by an edge rule, on `/`, `/pricing`, or `/docs`. A training disallow is not that risk. A control token is not that risk.

## What a disallow does

- Googlebot: drops the path from Google Search, including AI Overviews and AI Mode. AI Overviews and AI Mode are also governed by the Search Console generative-AI setting and by page snippet rules (`noindex`, `nosnippet`, `max-snippet`, `data-nosnippet`). `Google-Extended` does not do this job.
- Google-Extended: no crawler of its own. Disallow limits training and grounding outside Search. The site can remain in Google Search, AI Overviews, and AI Mode.
- GoogleOther: generic non-search fetch. Not Googlebot.
- Google-CloudVertexBot: a fetch a site owner requested. Not AI Overviews.
- Google-Agent: user-triggered agent fetcher. The vendor says these fetchers generally ignore robots.txt.
- bingbot: the Bing index that Copilot search reads.
- OAI-SearchBot: ChatGPT search answers. A navigational link can remain. Independent of GPTBot. Allow about a day for a file change to show up.
- GPTBot: training opt-out. Not the search switch.
- ChatGPT-User: user-triggered fetch. The vendor says robots.txt may not apply. OAI-AdsBot visits ad landing pages only.
- ClaudeBot: future training material. Claude-SearchBot: Claude search index. Claude-User: user-triggered fetch, and this vendor says its bots honor robots.txt. Claude-Agent is a hosted browser for a task and is not one of those three tokens. Confirm the source address; a user-agent string can be copied.
- PerplexityBot: Perplexity search results. Perplexity-User generally ignores robots.txt.
- Applebot: Apple search crawl. Applebot-Extended is a training opt-out and does not crawl by itself.
- CCBot: later Common Crawl datasets.
- Meta-ExternalAgent: training and direct indexing. Meta-WebIndexer: Meta AI search citations. Meta-ExternalFetcher may bypass robots.txt.
- Amazonbot: may train Amazon models. Amzn-SearchBot is the search index and is documented as not a training crawl. Amzn-User may not follow every rule.
- MistralAI-Training and MistralAI-Index are separate. MistralAI-User has no clear robots.txt promise in the vendor material this catalog was checked against.
- DuckAssistBot: cited answers, not a training crawl.
- Bytespider: no vendor page confirms a purpose. Match the token. Do not invent one.
- anthropic-ai and Claude-Web: legacy names. A leftover rule does not control ClaudeBot, Claude-SearchBot, or Claude-User.

## Tokens

Googlebot, bingbot, OAI-SearchBot, ChatGPT-User, GPTBot, OAI-AdsBot, Claude-SearchBot, Claude-User, ClaudeBot, Claude-Agent, PerplexityBot, Perplexity-User, Google-Extended, GoogleOther, Google-CloudVertexBot, Google-Agent, Applebot, Applebot-Extended, CCBot, Meta-ExternalAgent, Meta-ExternalFetcher, Meta-WebIndexer, Amazonbot, Amzn-SearchBot, Amzn-User, MistralAI-Training, MistralAI-Index, MistralAI-User, DuckAssistBot, Bytespider, anthropic-ai, Claude-Web.

An edge block (a firewall or bot fight returning 401, 403, or a challenge) overrides an allow in the file. Pass those rows as `edgeBlocks`. A user-agent string is not proof of who connected. Where the vendor publishes address ranges, match the source address too. This script does not fetch those ranges.
