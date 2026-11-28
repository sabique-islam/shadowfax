#!/usr/bin/env node
'use strict';

const assert = require('assert');
const { build } = require('../scripts/panel.js');

const panel = build({
  category: 'invoice tool',
  product: 'Northstar',
  aliases: ['Northstar App'],
  personas: ['bookkeeper'],
  budgets: ['50 a month'],
  countries: ['Germany'],
  useCases: ['recurring invoices'],
  competitors: ['Paperline', 'Ledger Fox'],
  buyerPhrases: ['send invoices without chasing'],
  jargonPhrases: ['accounts receivable automation'],
});

assert.strictEqual(panel.ok, true);
assert.strictEqual(panel.discoveryPrompts, 7);
assert.strictEqual(panel.brandedPrompts, 5);
assert.ok(panel.prompts.filter((p) => p.branded).every((p) => p.countsTowardDiscovery === false));
assert.ok(panel.prompts.filter((p) => p.countsTowardDiscovery).every((p) => !/northstar/i.test(p.text)));
assert.ok(panel.prompts.some((p) => p.intent === 'best' && p.country === 'Germany' && p.budget === '50 a month'));
assert.ok(panel.prompts.some((p) => p.intent === 'comparison' && p['competitors'].join('|') === 'Ledger Fox|Paperline'));
assert.ok(panel.prompts.some((p) => p.wording === 'buyer' && p.pairId === 'w01'));
assert.ok(panel.prompts.some((p) => p.wording === 'jargon' && p.pairId === 'w01'));
assert.deepStrictEqual(panel.runOn.surfaces, ['api', 'consumer']);
assert.ok(panel.runOn.engines.includes('google-ai'));
assert.ok(panel.runOn.engines.includes('gemini'));

const leaked = build({
  category: 'invoice tool',
  product: 'Northstar',
  buyerPhrases: ['is Northstar worth it'],
  jargonPhrases: ['accounts receivable automation'],
  useCases: ['recurring invoices'],
});
const leakedPrompt = leaked.prompts.find((p) => p.wording === 'buyer');
assert.strictEqual(leakedPrompt.branded, true);
assert.strictEqual(leakedPrompt.countsTowardDiscovery, false);

const capped = build({
  category: 'invoice tool',
  product: 'Northstar',
  personas: ['bookkeeper', 'controller'],
  countries: ['Germany', 'Japan'],
  useCases: ['recurring invoices'],
  maxUnbranded: 3,
});
assert.strictEqual(capped.discoveryPrompts, 3);
assert.ok(capped.brandedPrompts > 0);
assert.strictEqual(capped.prompts[0].id, 'p0001');

const missing = build({});
assert.strictEqual(missing.ok, false);

console.log('ok panel', panel.discoveryPrompts, panel.brandedPrompts);
