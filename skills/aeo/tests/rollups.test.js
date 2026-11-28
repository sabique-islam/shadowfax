#!/usr/bin/env node
'use strict';

const assert = require('assert');
const { discoverCompetitors } = require('../scripts/discover-competitors.js');
const { zeroRecommendations } = require('../scripts/zero-recommendations.js');
const { aggregateCitations } = require('../scripts/aggregate-citations.js');
const { diffRuns } = require('../scripts/diff-runs.js');

const discovered = discoverCompetitors({
  knownIds: ['us', 'fox'],
  readings: [
    { branded: false, discovered: [{ name: 'Paperline', via: 'list' }, { name: 'paperline', via: 'list' }] },
    { branded: false, discovered: [{ name: 'Paperline', via: 'sentence' }] },
    { branded: true, discovered: [{ name: 'Quiet Ledger', via: 'labeled' }] },
  ],
});
assert.strictEqual(discovered['competitors'][0].name, 'Paperline');
assert.strictEqual(discovered['competitors'][0].discoveryReadings, 2);
assert.strictEqual(discovered['competitors'][1].name, 'Quiet Ledger');
assert.strictEqual(discovered['competitors'][1].discoveryReadings, 0);

const zeros = zeroRecommendations({
  readings: [
    { promptId: 'b', branded: false, engine: 'Claude', recommendations: [], text: 'best ledger' },
    { promptId: 'a', branded: false, engine: 'chatgpt', recommendations: [{ id: 'us' }] },
    { promptId: 'b', branded: true, recommendations: [] },
    { promptId: 'a', branded: false, engine: 'gemini', surface: 'consumer', recommendations: [] },
  ],
});
assert.strictEqual(zeros.readings, 2);
assert.deepStrictEqual(
  zeros.prompts.map((p) => p.promptId),
  ['a', 'b']
);
assert.ok(zeros.prompts[0].engines.includes('gemini/consumer'));

const cites = aggregateCitations({
  readings: [
    {
      promptId: 'p1',
      engine: 'ChatGPT',
      citations: [{ urls: ['Ledger-Fox.test/pricing#price', 'ledger-fox.test/pricing'] }, { urls: ['roundup.example.test/best'] }],
    },
    { promptId: 'p2', engine: 'perplexity', urls: ['roundup.example.test/best?utm=1'] },
  ],
});
assert.strictEqual(cites.skipped, 0);
assert.strictEqual(cites.urls[0].url, 'roundup.example.test/best');
assert.strictEqual(cites.urls[0].count, 2);
assert.deepStrictEqual(cites.urls.find((u) => u.url === 'ledger-fox.test/pricing').engines, ['chatgpt']);
assert.strictEqual(cites.domains.find((d) => d.domain === 'roundup.example.test').count, 2);

const diff = diffRuns({
  left: {
    id: 'run-a',
    readings: [
      {
        promptId: 'p1',
        engine: 'chatgpt',
        surface: 'consumer',
        country: 'Germany',
        recommendations: [
          { id: 'fox', rank: 1 },
          { id: 'us', rank: 2 },
        ],
        mentions: [{ id: 'fox' }, { id: 'us' }],
        urls: ['ledger-fox.test/a'],
      },
      { promptId: 'p2', engine: 'chatgpt', surface: 'consumer', country: 'Germany', recommendations: [{ id: 'us', rank: 1 }], mentions: [{ id: 'us' }], urls: [] },
    ],
  },
  right: {
    id: 'run-b',
    readings: [
      {
        promptId: 'p1',
        engine: 'chatgpt',
        surface: 'consumer',
        country: 'Germany',
        recommendations: [{ id: 'us', rank: 1 }],
        mentions: [{ id: 'us' }],
        urls: ['northstar.test/pricing', 'ledger-fox.test/a'],
      },
    ],
  },
});
assert.strictEqual(diff.changed, 1);
assert.strictEqual(diff.unchanged, 0);
assert.strictEqual(diff.onlyLeft, 1);
assert.deepStrictEqual(diff.rows[0].recommendations.from, ['fox', 'us']);
assert.deepStrictEqual(diff.rows[0].recommendations.to, ['us']);
assert.deepStrictEqual(diff.rows[0].urls.added, ['northstar.test/pricing']);
assert.strictEqual(diff.rows[1].change, 'only-left');

console.log('ok aeo rollups');
