#!/usr/bin/env node
'use strict';

const assert = require('assert');
const { analyze } = require('../scripts/logs.js');
const { pageSignals } = require('../scripts/page-signals.js');

const logs = analyze({
  lines: [
    { ua: 'Mozilla/5.0 compatible; GPTBot/1.4', path: '/pricing', status: 200 },
    { ua: 'Mozilla/5.0 compatible; ClaudeBot/1.0', path: '/docs', status: 403 },
    { ua: 'Mozilla/5.0 compatible; ClaudeBot/1.0', path: '/docs', status: 200 },
    { ua: 'ordinary browser', path: '/', status: 200 },
    'not a log line',
  ],
});
assert.strictEqual(logs.parsed, 4);
assert.strictEqual(logs.unparsed, 1);
assert.strictEqual(logs.matched, 3);
const claude = logs.bots.find((b) => b.token === 'ClaudeBot');
assert.strictEqual(claude.hits, 2);
assert.strictEqual(claude.paths[0].path, '/docs');
assert.strictEqual(claude.statuses['403'], 1);
assert.strictEqual(logs.unmatchedAgents[0].ua, 'ordinary browser');

const combined = analyze({
  text: '203.0.113.5 - - [28/Nov/2026:00:00:00 +0000] "GET /pricing" 200 100 "-" "Mozilla/5.0 compatible; PerplexityBot/1.0"\n',
});
assert.strictEqual(combined.bots[0].token, 'PerplexityBot');
assert.strictEqual(combined.bots[0].paths[0].path, '/pricing');

const html = [
  '<html><head><title>Pricing</title>',
  '<link rel="canonical" href="/pricing">',
  '<meta name="robots" content="index,follow">',
  '</head><body>',
  '<h1>Pricing</h1><p>Solo is 12 a month</p>',
  '<script>var hidden = "payroll module";</script>',
  '<noscript>Enable scripts for the grid</noscript>',
  '</body></html>',
].join('');

const page = pageSignals({
  html,
  phrases: ['Solo is 12 a month', 'payroll module', 'Enable scripts for the grid', 'missing phrase'],
  llms: '# Northstar\n\n> Sends invoices.\n\n## Docs\n\n- [Pricing](northstar.test/pricing): current plans\n',
  urls: [
    { url: 'northstar.test/pricing', status: 200 },
    { url: 'northstar.test/old', status: 404 },
  ],
});
assert.strictEqual(page.noJs.phrases.find((p) => p.phrase === 'Solo is 12 a month').where, 'static');
assert.strictEqual(page.noJs.phrases.find((p) => p.phrase === 'payroll module').where, 'script-only');
assert.strictEqual(page.noJs.phrases.find((p) => p.phrase === 'Enable scripts for the grid').where, 'noscript-only');
assert.strictEqual(page.noJs.phrases.find((p) => p.phrase === 'missing phrase').where, 'missing');
assert.strictEqual(page.noJs.ok, false);
assert.ok(page.index.findings.some((f) => f.kind === 'relative-canonical'));
assert.strictEqual(page.llms.ok, true);
assert.strictEqual(page.llms.links[0].dest, 'northstar.test/pricing');
assert.deepStrictEqual(page.urls.dead, [{ url: 'northstar.test/old', status: 404 }]);

const brokenLlms = pageSignals({ llms: 'No heading here\n' });
assert.strictEqual(brokenLlms.llms.ok, false);
assert.ok(brokenLlms.llms.errors.includes('missing-h1'));

console.log('ok crawl signals');
