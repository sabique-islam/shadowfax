#!/usr/bin/env node
'use strict';

const fs = require('fs');

const DEFAULT_WEIGHTS = {
  customerSignal: 5,
  signupLoss: 8,
  demoLoss: 13,
  citedWithoutRecommendation: 3,
  intent: { best: 3, alternatives: 3, comparison: 2, pricing: 2, wording: 2 },
};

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

function prioritize(input) {
  const gaps = Array.isArray(input && input.gaps) ? input.gaps : null;
  if (!gaps) return { ok: false, error: 'gaps required' };
  const weights = Object.assign({}, DEFAULT_WEIGHTS, input.weights || {});
  weights.intent = Object.assign({}, DEFAULT_WEIGHTS.intent, (input.weights && input.weights.intent) || {});
  const ranked = [];
  const closed = [];
  for (const gap of gaps) {
    if (!gap || !gap.id) return { ok: false, error: 'each gap needs an id' };
    const signals = Number(gap.customerSignals || 0);
    const signups = Number(gap.signupLoss || 0);
    const demos = Number(gap.demoLoss || 0);
    const cost = signals * weights.customerSignal + signups * weights.signupLoss + demos * weights.demoLoss;
    const intentWeight = weights.intent[gap.intent] || 1;
    const known = cost > 0;
    if (gap.ourRecommended) {
      closed.push({ id: String(gap.id), reason: 'already-recommended' });
      continue;
    }
    const citedBonus = gap.ourCited ? weights.citedWithoutRecommendation : 0;
    const total = known ? cost * intentWeight + citedBonus : 0;
    let tier = 2;
    if (known) tier = 0;
    else if (gap.ourCited) tier = 1;
    ranked.push({
      id: String(gap.id),
      promptId: gap.promptId || null,
      question: gap.question || '',
      intent: gap.intent || '',
      tier,
      knownCost: known,
      score: total,
      intentWeight,
      ourCited: Boolean(gap.ourCited),
    });
  }
  ranked.sort((a, b) => a.tier - b.tier || b.score - a.score || b.intentWeight - a.intentWeight || a.id.localeCompare(b.id));
  closed.sort((a, b) => a.id.localeCompare(b.id));
  return { ok: true, ranked, closed };
}

function main() {
  let data;
  try {
    data = JSON.parse(readInput(process.argv[2]));
  } catch (e) {
    finish({ ok: false, error: 'invalid json' });
    return;
  }
  finish(prioritize(data));
}

module.exports = { prioritize, DEFAULT_WEIGHTS };

if (require.main === module) main();
