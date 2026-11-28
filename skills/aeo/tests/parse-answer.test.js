#!/usr/bin/env node
'use strict';

const assert = require('assert');
const { parseAnswer } = require('../scripts/parse-answer.js');

const brands = [
  { id: 'us', name: 'Northstar', aliases: ['Northstar App'], domains: ['northstar.test'] },
  { id: 'fox', name: 'Ledger Fox', aliases: [], domains: ['ledger-fox.test'] },
];

const listed = parseAnswer({
  promptId: 'p1',
  engine: 'ChatGPT',
  surface: 'consumer',
  country: 'Germany',
  branded: false,
  category: 'invoice tool',
  brands,
  citations: ['ledger-fox.test/pricing', 'notes.northstar.test/docs', 'other.test/post'],
  answer: [
    'The best invoice tool is not a single winner for every team.',
    '1. Ledger Fox for agencies',
    '2. Northstar for freelancers',
    '3. Paperline if you want a lighter ledger',
    'Avoid Northstar App when you need payroll.',
  ].join('\n'),
});
assert.strictEqual(listed.ok, true);
assert.strictEqual(listed.engine, 'chatgpt');
assert.deepStrictEqual(
  listed.recommendations.map((r) => r.id),
  ['fox', 'us']
);
assert.strictEqual(listed.recommendations[0].rank, 1);
assert.strictEqual(listed.recommendations[0].via, 'list');
assert.ok(listed.mentions.find((m) => m.id === 'us').count >= 2);
assert.deepStrictEqual(listed.citations.find((c) => c.id === 'us').urls, ['notes.northstar.test/docs']);
assert.deepStrictEqual(listed.citations.find((c) => c.id === 'fox').urls, ['ledger-fox.test/pricing']);
assert.ok(listed.discovered.some((d) => d.name === 'Paperline'));
assert.ok(!listed.recommendations.find((r) => r.via === 'list' && r.id === 'us' && r.rank > 2));

const sentence = parseAnswer({
  brands,
  answer: 'I recommend Northstar, not Ledger Fox. Northern Tools is unrelated.',
});
assert.deepStrictEqual(
  sentence.recommendations.map((r) => r.id),
  ['us']
);
assert.ok(sentence.mentions.some((m) => m.id === 'fox'));
assert.ok(!sentence.discovered.some((d) => d.name === 'Northern'));

const mentionOnly = parseAnswer({
  brands,
  answer: 'Northstar was founded as an invoice tool. See the docs for limits.',
});
assert.deepStrictEqual(mentionOnly.recommendations, []);
assert.strictEqual(mentionOnly.mentions[0].id, 'us');

const labeled = parseAnswer({
  brands,
  labeled: ['Paperline', 'Northstar', 'Northstar'],
  answer: '1. Ledger Fox',
});
assert.deepStrictEqual(
  labeled.recommendations.map((r) => r.id),
  ['us']
);
assert.strictEqual(labeled.recommendations[0].via, 'labeled');
assert.ok(labeled.discovered.some((d) => d.name === 'Paperline' && d.via === 'labeled'));
assert.ok(!labeled.discovered.some((d) => d.name === 'Ledger Fox'));

const missing = parseAnswer({ answer: 'hello' });
assert.strictEqual(missing.ok, false);

console.log('ok parse-answer');
