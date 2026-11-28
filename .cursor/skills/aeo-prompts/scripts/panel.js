#!/usr/bin/env node
'use strict';

const fs = require('fs');

const ENGINES = ['chatgpt', 'claude', 'gemini', 'perplexity', 'google-ai'];
const SURFACES = ['api', 'consumer'];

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

function cleanList(value) {
  const list = Array.isArray(value) ? value : [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const text = String(item || '').replace(/\s+/g, ' ').trim();
    const key = text.toLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out.sort((a, b) => a.localeCompare(b));
}

function cells(lists) {
  const dims = lists.map((list) => (list.length ? list : ['']));
  let rows = [{}];
  const keys = ['persona', 'budget', 'country', 'useCase'];
  dims.forEach((dim, i) => {
    const next = [];
    for (const row of rows) {
      for (const value of dim) next.push(Object.assign({}, row, { [keys[i]]: value }));
    }
    rows = next;
  });
  return rows;
}

function containsBrand(text, names) {
  const hay = String(text || '').toLowerCase();
  return names.some((name) => name && hay.includes(String(name).toLowerCase()));
}

function sentence(parts) {
  return parts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

function build(spec) {
  if (!spec || !String(spec.category || '').trim()) return { ok: false, error: 'category required' };
  const category = String(spec.category).replace(/\s+/g, ' ').trim();
  const product = String(spec.product || '').replace(/\s+/g, ' ').trim();
  const names = [product].concat(spec.aliases || []).map((s) => String(s || '').trim()).filter(Boolean);
  const personas = cleanList(spec.personas);
  const budgets = cleanList(spec.budgets);
  const countries = cleanList(spec.countries);
  const useCases = cleanList(spec.useCases);
  const competitors = cleanList(spec['competitors']).filter((name) => !containsBrand(name, names));
  const buyer = cleanList(spec.buyerPhrases);
  const jargon = cleanList(spec.jargonPhrases);
  const grid = cells([personas, budgets, countries, useCases.length ? useCases : ['']]);
  const prompts = [];

  function push(row) {
    const branded = Boolean(row.branded) || containsBrand(row.text, names);
    prompts.push({
      text: row.text,
      branded,
      countsTowardDiscovery: !branded,
      intent: row.intent,
      persona: row.persona || '',
      budget: row.budget || '',
      country: row.country || '',
      useCase: row.useCase || '',
      wording: row.wording || '',
      pairId: row.pairId || '',
      competitors: row['competitors'] || [],
    });
  }

  for (const slot of grid) {
    push({
      intent: 'best',
      text: sentence([
        'What is the best ' + category,
        slot.useCase ? 'for ' + slot.useCase : '',
        slot.persona ? 'for a ' + slot.persona : '',
        slot.country ? 'in ' + slot.country : '',
        slot.budget ? 'on a budget of ' + slot.budget : '',
      ]) + '?',
      ...slot,
    });
    push({
      intent: 'pricing',
      text: sentence([
        'What does a ' + category + ' cost',
        slot.useCase ? 'for ' + slot.useCase : '',
        slot.persona ? 'for a ' + slot.persona : '',
        slot.country ? 'in ' + slot.country : '',
        slot.budget ? 'on a budget of ' + slot.budget : '',
      ]) + '?',
      ...slot,
    });
  }

  const altSlots = cells([personas, [''], countries, useCases.length ? useCases : ['']]);
  for (const competitor of competitors) {
    for (const slot of altSlots) {
      push({
        intent: 'alternatives',
        text: sentence([
          'What are the alternatives to ' + competitor,
          slot.useCase ? 'for ' + slot.useCase : '',
          slot.persona ? 'for a ' + slot.persona : '',
          slot.country ? 'in ' + slot.country : '',
        ]) + '?',
        competitors: [competitor],
        persona: slot.persona,
        country: slot.country,
        useCase: slot.useCase,
        budget: '',
      });
    }
  }

  const pairSlots = cells([[''], [''], countries, useCases.length ? useCases : ['']]);
  for (let i = 0; i < competitors.length; i++) {
    for (let j = i + 1; j < competitors.length; j++) {
      const pair = [competitors[i], competitors[j]];
      for (const slot of pairSlots) {
        push({
          intent: 'comparison',
          text: sentence([pair[0] + ' vs ' + pair[1], slot.useCase ? 'for ' + slot.useCase : '', slot.country ? 'in ' + slot.country : '']) + '?',
          competitors: pair,
          country: slot.country,
          useCase: slot.useCase,
        });
      }
    }
  }

  const phraseCount = Math.min(buyer.length, jargon.length);
  const phraseUses = useCases.length ? useCases : [''];
  for (let i = 0; i < phraseCount; i++) {
    for (const useCase of phraseUses) {
      const pairId = 'w' + String(i + 1).padStart(2, '0');
      push({
        intent: 'wording',
        wording: 'buyer',
        pairId,
        useCase,
        text: buyer[i] + '. What ' + category + ' fits' + (useCase ? ' ' + useCase : '') + '?',
      });
      push({
        intent: 'wording',
        wording: 'jargon',
        pairId,
        useCase,
        text: jargon[i] + '. What ' + category + ' fits' + (useCase ? ' ' + useCase : '') + '?',
      });
    }
  }

  if (product) {
    const brandSlots = cells([personas, [''], countries, useCases.length ? useCases : ['']]);
    for (const slot of brandSlots) {
      push({
        intent: 'branded-best',
        branded: true,
        text: sentence([
          'Is ' + product + ' a good ' + category,
          slot.useCase ? 'for ' + slot.useCase : '',
          slot.persona ? 'for a ' + slot.persona : '',
          slot.country ? 'in ' + slot.country : '',
        ]) + '?',
        ...slot,
        budget: '',
      });
    }
    for (const competitor of competitors) {
      for (const useCase of useCases.length ? useCases : ['']) {
        push({
          intent: 'branded-comparison',
          branded: true,
          text: sentence([product + ' vs ' + competitor, useCase ? 'for ' + useCase : '']) + '?',
          useCase,
          competitors: [competitor],
        });
      }
    }
    push({
      intent: 'branded-pricing',
      branded: true,
      text: 'How much does ' + product + ' cost?',
    });
    for (const useCase of useCases.length ? useCases : ['']) {
      push({
        intent: 'branded-alternatives',
        branded: true,
        text: sentence(['What are alternatives to ' + product, useCase ? 'for ' + useCase : '']) + '?',
        useCase,
      });
    }
  }

  prompts.sort((a, b) => {
    if (a.branded !== b.branded) return a.branded ? 1 : -1;
    return (
      a.intent.localeCompare(b.intent) ||
      a.country.localeCompare(b.country) ||
      a.persona.localeCompare(b.persona) ||
      a.budget.localeCompare(b.budget) ||
      a.useCase.localeCompare(b.useCase) ||
      a.wording.localeCompare(b.wording) ||
      a.text.localeCompare(b.text)
    );
  });

  const max = Number(spec.maxUnbranded || 0);
  let unbranded = prompts.filter((p) => !p.branded);
  const branded = prompts.filter((p) => p.branded);
  if (max && unbranded.length > max) {
    const picked = [];
    const used = new Set();
    for (let i = 0; i < max; i++) {
      const idx = Math.min(unbranded.length - 1, Math.floor((i * unbranded.length) / max));
      if (used.has(idx)) continue;
      used.add(idx);
      picked.push(unbranded[idx]);
    }
    unbranded = picked;
  }
  const finalPrompts = unbranded.concat(branded);
  finalPrompts.forEach((prompt, i) => {
    prompt.id = 'p' + String(i + 1).padStart(4, '0');
  });

  return {
    ok: true,
    category,
    product: product || null,
    discoveryPrompts: unbranded.length,
    brandedPrompts: branded.length,
    runOn: {
      engines: cleanList(spec.engines && spec.engines.length ? spec.engines : ENGINES),
      surfaces: SURFACES.slice(),
    },
    prompts: finalPrompts,
  };
}

function main() {
  let data;
  try {
    data = JSON.parse(readInput(process.argv[2]));
  } catch (e) {
    finish({ ok: false, error: 'invalid json' });
    return;
  }
  finish(build(data));
}

module.exports = { build, ENGINES, SURFACES };

if (require.main === module) main();
