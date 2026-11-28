#!/usr/bin/env node
'use strict';

const fs = require('fs');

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

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sentences(text) {
  return String(text || '')
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function tokens(text) {
  return new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 3)
  );
}

function jaccard(a, b) {
  let inter = 0;
  for (const token of a) if (b.has(token)) inter++;
  const union = a.size + b.size - inter;
  return union ? inter / union : 0;
}

function round4(n) {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

function limitValues(truth) {
  const values = new Set();
  for (const plan of truth.plans || []) {
    for (const value of Object.values(plan.limits || {})) {
      if (typeof value === 'number') values.add(value);
    }
  }
  return values;
}

function planPrices(truth) {
  return (truth.plans || [])
    .filter((plan) => typeof plan.price === 'number')
    .map((plan) => ({ name: plan.name || '', price: plan.price, currency: plan.currency || '' }));
}

function extractAmounts(sentence) {
  const found = [];
  const re = /(?:(usd|eur|gbp|\$|€|£)\s*)(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)(?:\s*(usd|eur|gbp|dollars|euros|pounds))?(?:\s*(\/\s*mo|per month|a month))/gi;
  let m;
  while ((m = re.exec(sentence))) {
    const raw = m[2] || m[3];
    const amount = Number(String(raw).replace(',', '.'));
    if (Number.isNaN(amount)) continue;
    const cue = ((m[1] || '') + (m[4] || '') + (m[5] || '')).toLowerCase();
    const currency = /eur|€/.test(cue) ? 'EUR' : /gbp|£|pound/.test(cue) ? 'GBP' : /usd|\$|dollar/.test(cue) ? 'USD' : '';
    const perMonth = /mo|month/.test(cue);
    found.push({ amount, currency, perMonth, index: m.index });
  }
  return found;
}

function affirms(sentence, feature) {
  const featureRe = escapeRe(feature).replace(/\s+/g, '\\s+');
  const claim = new RegExp('(?:include|includes|including|has|have|with|support|supports|offers|offer)s?\\s+' + featureRe + '\\b', 'i');
  if (!claim.test(sentence)) return false;
  const denied = new RegExp('(?:do not|don\'t|does not|doesn\'t|without|no|not)\\s+(?:\\w+\\s+){0,4}' + featureRe + '\\b', 'i');
  return !denied.test(sentence);
}

function factCheck(input) {
  const truth = input && input.truth;
  const answers = input && input.answers;
  if (!truth || !truth.name) return { ok: false, error: 'truth.name required' };
  if (!Array.isArray(answers)) return { ok: false, error: 'answers required' };
  const prices = planPrices(truth);
  const limits = limitValues(truth);
  const notFeatures = (truth.notFeatures || []).map((f) => String(f).trim()).filter(Boolean);
  const confused = (truth.confusedWith || []).map((item) => (typeof item === 'string' ? { name: item } : item)).filter((item) => item && item.name);
  const truthTokens = tokens(truth.description || '');
  const findings = [];

  function add(row) {
    findings.push(row);
  }

  for (const answer of answers) {
    if (!answer || !answer.id) return { ok: false, error: 'each answer needs an id' };
    const text = String(answer.text || '');
    for (const sentence of sentences(text)) {
      const priceCue = /\b(price|priced|pricing|costs?|charges?|plan)\b/i.test(sentence);
      for (const amount of extractAmounts(sentence)) {
        if (!amount.perMonth && !amount.currency && !priceCue) continue;
        if (limits.has(amount.amount) && !amount.perMonth && !amount.currency) continue;
        const matched = prices.some((plan) => plan.price === amount.amount && (!amount.currency || !plan.currency || plan.currency === amount.currency));
        if (!matched) {
          add({
            kind: 'wrong-price',
            severity: 'high',
            answerId: answer.id,
            amount: amount.amount,
            currency: amount.currency || null,
            snippet: sentence,
          });
        }
      }
      for (const feature of notFeatures) {
        if (affirms(sentence, feature)) {
          add({ kind: 'invented-feature', severity: 'high', answerId: answer.id, feature, snippet: sentence });
        }
      }
      if (input.strictFeatures) {
        const known = new Set((truth.features || []).map((f) => String(f).toLowerCase()));
        const extra = sentence.match(/\b(?:includes|supports|offers)\s+([a-z][a-z0-9 -]{2,40})/i);
        if (extra) {
          const feature = extra[1].trim().replace(/[.,]$/, '');
          const denied = notFeatures.some((f) => f.toLowerCase() === feature.toLowerCase());
          if (!denied && !known.has(feature.toLowerCase()) && affirms(sentence, feature)) {
            add({ kind: 'invented-feature', severity: 'review', answerId: answer.id, feature, snippet: sentence });
          }
        }
      }
      for (const other of confused) {
        const re = new RegExp('(^|[^A-Za-z0-9])' + escapeRe(other.name) + '(?=$|[^A-Za-z0-9])', 'i');
        if (re.test(sentence)) {
          add({
            kind: 'entity-confusion',
            severity: 'review',
            answerId: answer.id,
            other: other.name,
            snippet: sentence,
          });
        }
      }
    }
  }

  for (const profile of input.profiles || []) {
    const profileTokens = tokens(profile.description || '');
    if (truthTokens.size < 3 || profileTokens.size < 3) continue;
    const score = jaccard(truthTokens, profileTokens);
    if (score < 0.2) {
      add({
        kind: 'description-drift',
        severity: 'review',
        source: profile.source || 'unknown',
        overlap: round4(score),
        snippet: String(profile.description || '').slice(0, 180),
      });
    }
  }

  findings.sort((a, b) =>
    a.kind.localeCompare(b.kind) ||
    String(a.answerId || '').localeCompare(String(b.answerId || '')) ||
    String(a.feature || a.other || a.source || '').localeCompare(String(b.feature || b.other || b.source || '')) ||
    String(a.snippet || '').localeCompare(String(b.snippet || ''))
  );

  return { ok: true, findings, counts: countKinds(findings) };
}

function countKinds(findings) {
  const counts = {};
  for (const finding of findings) counts[finding.kind] = (counts[finding.kind] || 0) + 1;
  return counts;
}

function main() {
  let data;
  try {
    data = JSON.parse(readInput(process.argv[2]));
  } catch (e) {
    finish({ ok: false, error: 'invalid json' });
    return;
  }
  finish(factCheck(data));
}

module.exports = { factCheck };

if (require.main === module) main();
