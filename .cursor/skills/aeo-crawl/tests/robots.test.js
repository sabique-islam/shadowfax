#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { assess, CRAWLERS } = require('../scripts/robots.js');

const robots = [
  'User-agent: *',
  'Disallow: /admin',
  '',
  'User-agent: GPTBot',
  'Allow: /',
  '',
  'User-agent: Googlebot',
  'Disallow: /',
  'Allow: /pricing',
  '',
  'User-agent: *',
  'Disallow: /secret$',
].join('\n');

const report = assess({
  robots,
  tokens: ['GPTBot', 'OAI-SearchBot', 'Googlebot', 'ChatGPT-User', 'Google-Extended'],
  paths: ['/', '/pricing', '/docs'],
  privatePaths: ['/admin'],
  edgeBlocks: [{ token: 'OAI-SearchBot', path: '/pricing', status: 403, source: 'cloudflare' }],
});

assert.strictEqual(report.ok, true);
assert.strictEqual(report.matchRule, 'longest-match, allow-wins-ties, named-group-replaces-star');
const gpt = report.tokens.find((t) => t.token === 'GPTBot');
assert.ok(gpt.paths.every((p) => p.decision === 'allow'));
assert.deepStrictEqual(gpt.privatePathsOpen, ['/admin']);
assert.strictEqual(gpt.searchVisibilityRisk, false);
const search = report.tokens.find((t) => t.token === 'OAI-SearchBot');
assert.strictEqual(search.paths.find((p) => p.path === '/').decision, 'allow');
assert.strictEqual(search.paths.find((p) => p.path === '/docs').decision, 'allow');
assert.strictEqual(search.practical, 'blocked-at-edge');
assert.strictEqual(search.searchVisibilityRisk, true);
const google = report.tokens.find((t) => t.token === 'Googlebot');
assert.strictEqual(google.paths.find((p) => p.path === '/pricing').decision, 'allow');
assert.strictEqual(google.paths.find((p) => p.path === '/docs').decision, 'disallow');
assert.strictEqual(google.searchVisibilityRisk, true);
const fetchBot = report.tokens.find((t) => t.token === 'ChatGPT-User');
assert.strictEqual(fetchBot.practical, 'not-enforced');
const extended = report.tokens.find((t) => t.token === 'Google-Extended');
assert.strictEqual(extended.practical, 'control-token');
assert.strictEqual(extended.searchVisibilityRisk, false);

const tie = assess({
  robots: 'User-agent: *\nAllow: /docs\nDisallow: /docs\n',
  tokens: ['GPTBot'],
  paths: ['/docs'],
});
assert.strictEqual(tie.tokens[0].paths[0].decision, 'allow');

const anchored = assess({
  robots: 'User-agent: *\nDisallow: /docs$\n',
  tokens: ['ClaudeBot'],
  paths: ['/docs', '/docs/guide'],
});
assert.strictEqual(anchored.tokens[0].paths[0].decision, 'disallow');
assert.strictEqual(anchored.tokens[0].paths[1].decision, 'allow');

const reference = fs.readFileSync(path.join(__dirname, '..', 'references', 'crawlers.md'), 'utf8');
for (const crawler of CRAWLERS) {
  assert.ok(reference.includes(crawler.token), crawler.token);
}

console.log('ok robots', CRAWLERS.length);
