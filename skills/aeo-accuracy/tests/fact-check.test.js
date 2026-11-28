#!/usr/bin/env node
'use strict';

const assert = require('assert');
const { factCheck } = require('../scripts/fact-check.js');

const truth = {
  name: 'Northstar',
  description: 'Sends recurring invoices and exports a tax-ready file for freelancers.',
  plans: [{ name: 'Solo', price: 12, currency: 'USD', interval: 'month', limits: { invoices: 50 } }],
  features: ['recurring invoices', 'tax export'],
  notFeatures: ['payroll'],
  confusedWith: [{ name: 'Northstar Analytics' }],
};

const result = factCheck({
  truth,
  answers: [
    { id: 'a1', text: 'The Solo plan costs $19 per month and includes payroll.' },
    { id: 'a2', text: 'The Solo plan costs $12 per month. It does not include payroll.' },
    { id: 'a3', text: 'Northstar Analytics is the invoice tool teams mean.' },
  ],
  profiles: [
    { source: 'review-profile', description: 'A photo editor for sports teams and batch cropping.' },
    { source: 'homepage', description: 'Sends recurring invoices and exports a tax-ready file for freelancers.' },
  ],
});

assert.strictEqual(result.ok, true);
assert.ok(result.findings.some((f) => f.kind === 'wrong-price' && f.answerId === 'a1' && f.amount === 19));
assert.ok(!result.findings.some((f) => f.kind === 'wrong-price' && f.answerId === 'a2'));
assert.ok(result.findings.some((f) => f.kind === 'invented-feature' && f.answerId === 'a1' && f.feature === 'payroll'));
assert.ok(!result.findings.some((f) => f.kind === 'invented-feature' && f.answerId === 'a2'));
assert.ok(result.findings.some((f) => f.kind === 'entity-confusion' && f.other === 'Northstar Analytics'));
assert.ok(result.findings.some((f) => f.kind === 'description-drift' && f.source === 'review-profile'));
assert.ok(!result.findings.some((f) => f.source === 'homepage'));

console.log('ok fact-check', result.counts);
