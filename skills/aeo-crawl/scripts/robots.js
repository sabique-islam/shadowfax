#!/usr/bin/env node
'use strict';

const fs = require('fs');

const CRAWLERS = [
  { token: 'Googlebot', vendor: 'Google', kind: 'search-index', robots: 'honors', effect: 'Blocking removes the path from Google Search, including AI Overviews and AI Mode.' },
  { token: 'bingbot', vendor: 'Microsoft', kind: 'search-index', robots: 'honors', effect: 'Blocking removes the path from the Bing index that Copilot search reads.' },
  { token: 'OAI-SearchBot', vendor: 'OpenAI', kind: 'search', robots: 'honors', effect: 'Blocking keeps the path out of ChatGPT search answers. A navigational link can remain. Independent of GPTBot.' },
  { token: 'ChatGPT-User', vendor: 'OpenAI', kind: 'fetch', robots: 'may-ignore', effect: 'User-triggered fetch. The vendor says robots.txt may not apply.' },
  { token: 'GPTBot', vendor: 'OpenAI', kind: 'training', robots: 'honors', effect: 'Training opt-out. It does not by itself remove the site from ChatGPT search.' },
  { token: 'OAI-AdsBot', vendor: 'OpenAI', kind: 'ads', robots: 'honors', effect: 'Visits pages submitted as ads. Not the search index and not the training crawl.' },
  { token: 'Claude-SearchBot', vendor: 'Anthropic', kind: 'search', robots: 'honors', effect: 'Blocking keeps the path out of the index Claude search uses.' },
  { token: 'Claude-User', vendor: 'Anthropic', kind: 'fetch', robots: 'honors', effect: 'User-triggered fetch. This vendor says its bots honor robots.txt.' },
  { token: 'ClaudeBot', vendor: 'Anthropic', kind: 'training', robots: 'honors', effect: 'Asks that future material stay out of training sets. It does not by itself stop Claude search.' },
  { token: 'Claude-Agent', vendor: 'Anthropic', kind: 'fetch', robots: 'unknown', effect: 'Hosted browser for a user task. The three crawl tokens do not govern it. Confirm the source address; the user-agent string can be copied.' },
  { token: 'PerplexityBot', vendor: 'Perplexity', kind: 'search', robots: 'honors', effect: 'Blocking drops the path from Perplexity search results.' },
  { token: 'Perplexity-User', vendor: 'Perplexity', kind: 'fetch', robots: 'may-ignore', effect: 'User-triggered fetch. The vendor says it generally ignores robots.txt.' },
  { token: 'Google-Extended', vendor: 'Google', kind: 'control', robots: 'control-only', effect: 'No crawler of its own. Disallow limits training and grounding outside Search. It does not remove the site from Google Search, AI Overviews, or AI Mode.' },
  { token: 'GoogleOther', vendor: 'Google', kind: 'research', robots: 'honors', effect: 'Generic non-search fetch. Blocking it does not block Googlebot.' },
  { token: 'Google-CloudVertexBot', vendor: 'Google', kind: 'fetch', robots: 'honors', effect: 'Fetches a page a site owner asked Vertex AI Agents to read. Not AI Overviews.' },
  { token: 'Google-Agent', vendor: 'Google', kind: 'fetch', robots: 'may-ignore', effect: 'User-triggered agent fetcher. The vendor says these fetchers generally ignore robots.txt.' },
  { token: 'Applebot', vendor: 'Apple', kind: 'search-index', robots: 'honors', effect: 'Search crawl for Apple products. Training use is a separate token.' },
  { token: 'Applebot-Extended', vendor: 'Apple', kind: 'control', robots: 'control-only', effect: 'No crawler of its own. Disallow opts out of foundation-model training. Applebot can still crawl for search.' },
  { token: 'CCBot', vendor: 'Common Crawl', kind: 'training', robots: 'honors', effect: 'Blocking keeps the path out of later Common Crawl datasets.' },
  { token: 'Meta-ExternalAgent', vendor: 'Meta', kind: 'training', robots: 'honors', effect: 'Training and direct indexing crawl.' },
  { token: 'Meta-ExternalFetcher', vendor: 'Meta', kind: 'fetch', robots: 'may-ignore', effect: 'User-triggered fetch. The vendor says it may bypass robots.txt.' },
  { token: 'Meta-WebIndexer', vendor: 'Meta', kind: 'search', robots: 'honors', effect: 'Used for Meta AI search citations. Not the training token.' },
  { token: 'Amazonbot', vendor: 'Amazon', kind: 'training', robots: 'honors', effect: 'May be used to train Amazon models. Independent of the search token.' },
  { token: 'Amzn-SearchBot', vendor: 'Amazon', kind: 'search', robots: 'honors', effect: 'Search index. The vendor says this bot does not train models.' },
  { token: 'Amzn-User', vendor: 'Amazon', kind: 'fetch', robots: 'may-ignore', effect: 'Live user fetch. The vendor says it may not follow every robots.txt rule.' },
  { token: 'MistralAI-Training', vendor: 'Mistral', kind: 'training', robots: 'honors', effect: 'Training crawl. Independent of the index token.' },
  { token: 'MistralAI-Index', vendor: 'Mistral', kind: 'search', robots: 'honors', effect: 'Index crawl. The vendor says index content is not used for training.' },
  { token: 'MistralAI-User', vendor: 'Mistral', kind: 'fetch', robots: 'unknown', effect: 'User-triggered fetch. The vendor page reviewed here does not say whether robots.txt is honored.' },
  { token: 'DuckAssistBot', vendor: 'DuckDuckGo', kind: 'search', robots: 'honors', effect: 'Cited answers. The vendor says the crawl is not used to train models.' },
  { token: 'Bytespider', vendor: 'ByteDance', kind: 'unverified', robots: 'unknown', effect: 'No vendor page confirms what this token does. Match it in logs. Do not invent a purpose.' },
  { token: 'anthropic-ai', vendor: 'Anthropic', kind: 'legacy', robots: 'unknown', effect: 'Not in the current vendor bot list. A leftover rule does not control ClaudeBot, Claude-SearchBot, or Claude-User.' },
  { token: 'Claude-Web', vendor: 'Anthropic', kind: 'legacy', robots: 'unknown', effect: 'Not in the current vendor bot list. A leftover rule is not a current control.' },
];

const PRIMARY = new Set(['/', '/pricing', '/docs']);

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function ruleMatches(pattern, path) {
  if (!pattern) return false;
  let body = '';
  let end = false;
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === '*') body += '.*';
    else if (ch === '$' && i === pattern.length - 1) end = true;
    else body += escapeRe(ch);
  }
  return new RegExp('^' + body + (end ? '$' : '')).test(path);
}

function parseRobots(text) {
  const groups = [];
  const sitemaps = [];
  let current = null;
  function flush() {
    if (current && current.agents.length) groups.push(current);
    current = null;
  }
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\n/);
  for (const raw of lines) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) {
      flush();
      continue;
    }
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (key === 'user-agent') {
      if (!current || current.rulesStarted) {
        flush();
        current = { agents: [], allow: [], disallow: [], crawlDelay: null };
      }
      current.agents.push(value.toLowerCase());
    } else if (key === 'allow' || key === 'disallow' || key === 'crawl-delay') {
      if (!current) continue;
      current.rulesStarted = true;
      if (key === 'allow') current.allow.push(value);
      else if (key === 'disallow') current.disallow.push(value);
      else current.crawlDelay = value;
    } else if (key === 'sitemap') sitemaps.push(value);
  }
  flush();
  return { groups, sitemaps };
}

function decide(groups, token, path) {
  const name = String(token || '').toLowerCase();
  const specific = groups.filter((g) => g.agents.includes(name));
  const star = groups.filter((g) => g.agents.includes('*'));
  const chosen = specific.length ? specific : star;
  const candidates = [];
  let crawlDelay = null;
  for (const group of chosen) {
    if (group.crawlDelay && crawlDelay === null) crawlDelay = group.crawlDelay;
    for (const pattern of group.allow) {
      if (pattern && ruleMatches(pattern, path)) candidates.push({ type: 'allow', pattern, len: pattern.length });
    }
    for (const pattern of group.disallow) {
      if (pattern && ruleMatches(pattern, path)) candidates.push({ type: 'disallow', pattern, len: pattern.length });
    }
  }
  if (!candidates.length) {
    return { decision: 'allow', rule: null, starIgnored: specific.length > 0, crawlDelay };
  }
  const best = Math.max(...candidates.map((c) => c.len));
  const top = candidates.filter((c) => c.len === best);
  const allow = top.find((c) => c.type === 'allow');
  const winner = allow || top[0];
  return {
    decision: winner.type === 'allow' ? 'allow' : 'disallow',
    rule: winner.pattern,
    starIgnored: specific.length > 0,
    crawlDelay,
  };
}

function lookup(token) {
  return CRAWLERS.find((row) => row.token.toLowerCase() === String(token).toLowerCase()) || null;
}

function practicalFor(meta, paths, edgeHits) {
  if (edgeHits.length) return 'blocked-at-edge';
  if (!meta) return 'unknown-token';
  if (meta.robots === 'may-ignore') return 'not-enforced';
  if (meta.robots === 'control-only') return 'control-token';
  if (meta.robots === 'unknown') return 'unverified';
  const decisions = paths.map((p) => p.decision);
  if (decisions.every((d) => d === 'allow')) return 'allow';
  if (decisions.every((d) => d === 'disallow')) return 'blocked';
  return 'mixed';
}

function assess(input) {
  const text = input && typeof input.robots === 'string' ? input.robots : null;
  if (text === null) return { ok: false, error: 'robots text required' };
  const parsed = parseRobots(text);
  const paths = (input.paths && input.paths.length ? input.paths : ['/', '/pricing', '/docs', '/llms.txt']).map(String);
  const privatePaths = (input.privatePaths || []).map(String);
  const wanted = (input.tokens && input.tokens.length ? input.tokens : CRAWLERS.map((c) => c.token)).map(String);
  const edge = Array.isArray(input.edgeBlocks) ? input.edgeBlocks : [];
  const tokens = wanted.map((token) => {
    const meta = lookup(token);
    const pathRows = paths.map((path) => {
      const decision = decide(parsed.groups, token, path);
      const blocks = edge.filter((row) => String(row.token).toLowerCase() === token.toLowerCase() && row.path === path);
      return {
        path,
        decision: decision.decision,
        rule: decision.rule,
        starIgnored: decision.starIgnored,
        crawlDelay: decision.crawlDelay,
        edge: blocks.map((row) => ({ status: row.status, source: row.source || 'edge' })),
      };
    });
    const privatePathsOpen = [];
    const specific = parsed.groups.some((g) => g.agents.includes(token.toLowerCase()));
    if (specific) {
      for (const path of privatePaths) {
        const named = decide(parsed.groups, token, path);
        const star = decide(parsed.groups.filter((g) => g.agents.includes('*')), '*', path);
        if (named.decision === 'allow' && star.decision === 'disallow') privatePathsOpen.push(path);
      }
    }
    const edgeHits = pathRows.filter((row) => row.edge.length);
    const searchRisk = Boolean(
      meta &&
        (meta.kind === 'search' || meta.kind === 'search-index') &&
        meta.robots === 'honors' &&
        pathRows.some((row) => PRIMARY.has(row.path) && (row.decision === 'disallow' || row.edge.length))
    );
    return {
      token,
      vendor: meta ? meta.vendor : null,
      kind: meta ? meta.kind : 'unknown',
      robots: meta ? meta.robots : 'unknown',
      effect: meta ? meta.effect : 'No catalog entry. The file decision is only what the text says.',
      practical: practicalFor(meta, pathRows, edgeHits),
      searchVisibilityRisk: searchRisk,
      privatePathsOpen: privatePathsOpen.sort(),
      paths: pathRows,
    };
  });
  return {
    ok: true,
    matchRule: 'longest-match, allow-wins-ties, named-group-replaces-star',
    empty: String(text).trim() === '',
    sitemaps: parsed.sitemaps.slice().sort(),
    tokens,
  };
}

function readInput(file) {
  if (file) {
    if (!fs.existsSync(file)) {
      console.error(JSON.stringify({ ok: false, error: 'file not found: ' + file }));
      process.exit(2);
    }
    return fs.readFileSync(file, 'utf8');
  }
  return fs.readFileSync(0, 'utf8');
}

function finish(result) {
  const text = JSON.stringify(result, null, 2);
  if (!result.ok) {
    console.error(text);
    process.exit(1);
  }
  console.log(text);
}

function main() {
  let data;
  try {
    data = JSON.parse(readInput(process.argv[2]));
  } catch (e) {
    finish({ ok: false, error: 'invalid json' });
    return;
  }
  finish(assess(data));
}

module.exports = { CRAWLERS, parseRobots, decide, assess, ruleMatches };

if (require.main === module) main();
