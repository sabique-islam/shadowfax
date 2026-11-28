#!/usr/bin/env node
'use strict';

const fs = require('fs');

const TYPES = new Set(['question', 'comparison', 'benchmark', 'correction']);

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

function numbersIn(value, into) {
  if (typeof value === 'number') into.add(value);
  else if (Array.isArray(value)) value.forEach((item) => numbersIn(item, into));
  else if (value && typeof value === 'object') Object.values(value).forEach((item) => numbersIn(item, into));
}

function checkBrief(brief) {
  const errors = [];
  if (!brief || typeof brief !== 'object') return { ok: false, errors: ['expected an object'] };
  if (!TYPES.has(brief.type)) errors.push('type');
  if (!String(brief.question || '').trim()) errors.push('question');
  if (!String(brief.questionId || '').trim()) errors.push('questionId');
  const claims = Array.isArray(brief.claims) ? brief.claims : [];
  if (!claims.length) errors.push('claims');
  const truthIds = new Set((brief.truthIds || []).map(String));
  for (const claim of claims) {
    if (!claim || !String(claim.text || '').trim() || !claim.truthId) errors.push('claim-truth');
    else if (!truthIds.has(String(claim.truthId))) errors.push('unknown-truth:' + claim.truthId);
  }
  if (brief.type === 'comparison' && !(brief['competitors'] || []).length) errors.push('competitors');
  if (brief.type === 'benchmark') {
    const rows = brief.data && Array.isArray(brief.data.rows) ? brief.data.rows : [];
    if (!rows.length) errors.push('benchmark-data');
    const allowed = new Set();
    numbersIn(brief.data || {}, allowed);
    for (const claim of claims) {
      const nums = String(claim.text || '').match(/\d+(?:\.\d+)?/g) || [];
      for (const raw of nums) {
        if (!allowed.has(Number(raw))) errors.push('number-not-in-data:' + raw);
      }
    }
  }
  if (brief.type === 'correction') {
    if (!brief.citedUrl) errors.push('cited-url');
    if (brief.weWereRecommended !== false) errors.push('not-a-citation-gap');
  }
  return { ok: errors.length === 0, errors: [...new Set(errors)].sort() };
}

function main() {
  let data;
  try {
    data = JSON.parse(readInput(process.argv[2]));
  } catch (e) {
    finish({ ok: false, error: 'invalid json' });
    return;
  }
  const result = checkBrief(data);
  finish(result.ok ? result : Object.assign({ ok: false }, result));
}

module.exports = { checkBrief };

if (require.main === module) main();
