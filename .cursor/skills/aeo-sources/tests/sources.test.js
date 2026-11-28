#!/usr/bin/env node
'use strict';

const assert = require('assert');
const { classify } = require('../scripts/sources.js');
const { checkBrief } = require('../../aeo-pages/scripts/brief.js');
const { prioritize } = require('../../aeo-gaps/scripts/prioritize.js');

const sources = classify({
  ownedDomains: ['northstar.test'],
  hostRoles: { 'reviews.example.test': 'review', 'forum.example.test': 'community' },
  pages: [
    { url: 'roundup.example.test/best-invoice-tools', title: 'Best invoice tools', count: 4, author: 'Ada' },
    { url: 'reviews.example.test/northstar', title: 'Northstar review', count: 2, mentionsUs: true, stale: true, author: 'Bea' },
    { url: 'docs.northstar.test/pricing', title: 'Pricing', count: 3, recommendedUs: false },
    { url: 'forum.example.test/t/12', title: 'How do you invoice', count: 1 },
  ],
});
assert.strictEqual(sources.domains[0].domain, 'roundup.example.test');
assert.strictEqual(sources.domains[0].role, 'roundup');
assert.deepStrictEqual(sources.citedWithoutRecommendation, ['docs.northstar.test/pricing']);
assert.strictEqual(sources.outreach.find((row) => row.author === 'Ada').ask, 'consider');
assert.strictEqual(sources.outreach.find((row) => row.author === 'Bea').ask, 'correct');

const brief = checkBrief({
  type: 'benchmark',
  questionId: 'p0001',
  question: 'What is the best invoice tool for recurring invoices?',
  truthIds: ['plan-solo'],
  claims: [{ text: 'Solo sends an invoice in 4 minutes in the fixture.', truthId: 'plan-solo' }],
  data: { rows: [{ name: 'Northstar', minutes: 4 }] },
});
assert.strictEqual(brief.ok, true);

const bad = checkBrief({
  type: 'correction',
  questionId: 'p0002',
  question: 'best invoice tool',
  truthIds: ['plan-solo'],
  claims: [{ text: 'Unlimited payroll.', truthId: 'missing' }],
  weWereRecommended: true,
});
assert.strictEqual(bad.ok, false);
assert.ok(bad.errors.includes('cited-url'));
assert.ok(bad.errors.includes('not-a-citation-gap'));
assert.ok(bad.errors.includes('unknown-truth:missing'));

const gaps = prioritize({
  gaps: [
    { id: 'won', ourRecommended: true, customerSignals: 9, intent: 'best' },
    { id: 'demo', ourRecommended: false, demoLoss: 1, intent: 'best', question: 'best invoice tool' },
    { id: 'cited', ourRecommended: false, ourCited: true, intent: 'pricing', question: 'what does it cost' },
    { id: 'quiet', ourRecommended: false, intent: 'comparison' },
  ],
});
assert.deepStrictEqual(gaps.ranked.map((row) => row.id), ['demo', 'cited', 'quiet']);
assert.deepStrictEqual(gaps.closed.map((row) => row.id), ['won']);
assert.ok(gaps.ranked[0].score > gaps.ranked[1].score);

console.log('ok sources pages gaps');
