#!/usr/bin/env node
'use strict';

const assert = require('assert');
const { shareOfVoice } = require('../scripts/share-of-voice.js');

const result = shareOfVoice({
  us: 'us',
  brandIds: ['us', 'fox'],
  readings: [
    {
      promptId: 'p1',
      branded: false,
      engine: 'chatgpt',
      surface: 'consumer',
      country: 'Germany',
      recommendations: [
        { id: 'fox', rank: 1 },
        { id: 'us', rank: 2 },
      ],
      mentions: [{ id: 'us' }, { id: 'fox' }],
      citations: [{ id: 'fox' }],
    },
    {
      promptId: 'p1',
      branded: false,
      engine: 'chatgpt',
      surface: 'consumer',
      country: 'Germany',
      recommendations: [{ id: 'us', rank: 1 }],
      mentions: [{ id: 'us' }],
      citations: [],
    },
    {
      promptId: 'p2',
      branded: false,
      engine: 'chatgpt',
      surface: 'api',
      country: 'Germany',
      recommendations: [{ id: 'fox', rank: 1 }],
      mentions: [{ id: 'fox' }],
      citations: [{ id: 'fox' }],
    },
    {
      promptId: 'p3',
      branded: false,
      engine: 'claude',
      surface: 'consumer',
      country: 'Germany',
      recommendations: [],
      mentions: [],
      citations: [],
    },
    {
      promptId: 'p4',
      branded: true,
      engine: 'chatgpt',
      surface: 'consumer',
      country: 'Germany',
      recommendations: [{ id: 'us', rank: 1 }],
      mentions: [{ id: 'us' }],
      citations: [{ id: 'us' }],
    },
  ],
});

assert.strictEqual(result.ok, true);
assert.strictEqual(result.discoveryExcludesBranded, true);
assert.deepStrictEqual(result.droppedDuplicates, ['p1|chatgpt|consumer|Germany']);
assert.strictEqual(result.mixedSurfaces, true);
const all = result.groups.find((g) => g.key === 'all');
assert.strictEqual(all.readings, 3);
assert.strictEqual(all.excludedBranded, 1);
assert.strictEqual(all.withRecommendation, 2);
assert.strictEqual(all.zeroRecommendation, 1);
assert.deepStrictEqual(all.zeroPromptIds, ['p3']);
const us = all.brands.find((b) => b.id === 'us');
const fox = all.brands.find((b) => b.id === 'fox');
assert.strictEqual(us.recommendations, 1);
assert.strictEqual(us.presenceShare, 0.5);
assert.strictEqual(fox.recommendations, 2);
assert.strictEqual(fox.presenceShare, 1);
assert.strictEqual(fox.mentionRate, 0.6667);
assert.strictEqual(result.discoveryScore.bySurface.consumer, 1);
assert.strictEqual(result.discoveryScore.bySurface.api, 0);

const empty = shareOfVoice({ readings: [] });
assert.strictEqual(empty.ok, true);
assert.strictEqual(empty.discoveryScore.all, null);

console.log('ok share-of-voice');
