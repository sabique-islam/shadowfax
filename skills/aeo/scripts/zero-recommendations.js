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

function zeroRecommendations(data) {
  const readings = Array.isArray(data && data.readings) ? data.readings : null;
  if (!readings) return { ok: false, error: 'readings required' };
  const questions = [];
  for (const row of readings) {
    if (!row || !row.promptId) return { ok: false, error: 'each reading needs a promptId' };
    if (row.branded) continue;
    const recs = row.recommendations || [];
    if (recs.length) continue;
    questions.push({
      promptId: String(row.promptId),
      text: row.text || row.question || null,
      engine: row.engine ? String(row.engine).toLowerCase() : null,
      surface: row.surface ? String(row.surface).toLowerCase() : null,
      country: row.country || null,
      intent: row.intent || null,
    });
  }
  questions.sort((a, b) =>
    a.promptId.localeCompare(b.promptId) ||
    String(a.engine).localeCompare(String(b.engine)) ||
    String(a.surface).localeCompare(String(b.surface)) ||
    String(a.country).localeCompare(String(b.country))
  );
  const byPrompt = new Map();
  for (const q of questions) {
    if (!byPrompt.has(q.promptId)) byPrompt.set(q.promptId, { promptId: q.promptId, text: q.text, intent: q.intent, engines: [] });
    const slot = byPrompt.get(q.promptId);
    const label = [q.engine, q.surface, q.country].filter(Boolean).join('/');
    if (label && !slot.engines.includes(label)) slot.engines.push(label);
  }
  const prompts = [...byPrompt.values()].sort((a, b) => a.promptId.localeCompare(b.promptId));
  for (const prompt of prompts) prompt.engines.sort();
  return {
    ok: true,
    discoveryOnly: true,
    readings: questions.length,
    prompts,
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
  finish(zeroRecommendations(data));
}

module.exports = { zeroRecommendations };

if (require.main === module) main();
