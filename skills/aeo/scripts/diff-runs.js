#!/usr/bin/env node
'use strict';

const fs = require('fs');
const { parseLocator } = require('./url.js');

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

function keyOf(row) {
  return [row.promptId, row.engine || '', row.surface || '', row.country || ''].join('|');
}

function normReading(row) {
  if (!row || !row.promptId) return null;
  const recs = (row.recommendations || [])
    .map((rec, i) => ({
      id: String((rec && rec.id) || rec),
      rank: rec && rec.rank ? Number(rec.rank) : i + 1,
    }))
    .filter((rec) => rec.id && rec.id !== 'undefined');
  recs.sort((a, b) => a.rank - b.rank || a.id.localeCompare(b.id));
  const mentions = [...new Set((row.mentions || []).map((m) => String((m && m.id) || m)).filter(Boolean))].sort();
  const urls = [];
  for (const cite of row.citations || []) {
    const list = typeof cite === 'string' ? [cite] : (cite && cite.urls) || (cite && cite.url ? [cite.url] : []);
    for (const raw of list) {
      const loc = parseLocator(raw);
      if (loc) urls.push(loc.key);
    }
  }
  for (const raw of row.urls || []) {
    const loc = parseLocator(raw);
    if (loc) urls.push(loc.key);
  }
  return {
    promptId: String(row.promptId),
    engine: row.engine ? String(row.engine).toLowerCase() : '',
    surface: row.surface ? String(row.surface).toLowerCase() : '',
    country: row.country ? String(row.country) : '',
    recommendations: recs,
    mentions,
    urls: [...new Set(urls)].sort(),
  };
}

function index(readings) {
  const map = new Map();
  for (const row of readings || []) {
    const norm = normReading(row);
    if (!norm) return { ok: false, error: 'each reading needs a promptId' };
    const key = keyOf(norm);
    if (!map.has(key)) map.set(key, norm);
  }
  return { ok: true, map };
}

function sameIds(left, right) {
  if (left.length !== right.length) return false;
  for (let i = 0; i < left.length; i++) {
    if (left[i].id !== right[i].id || left[i].rank !== right[i].rank) return false;
  }
  return true;
}

function diffList(left, right) {
  const l = new Set(left);
  const r = new Set(right);
  return {
    added: [...r].filter((x) => !l.has(x)).sort(),
    removed: [...l].filter((x) => !r.has(x)).sort(),
  };
}

function diffRuns(data) {
  if (!data || !data.left || !data.right) return { ok: false, error: 'left and right required' };
  const left = index(data.left.readings || data.left);
  const right = index(data.right.readings || data.right);
  if (!left.ok) return left;
  if (!right.ok) return right;
  const keys = [...new Set([...left.map.keys(), ...right.map.keys()])].sort();
  const rows = [];
  let unchanged = 0;
  let onlyLeft = 0;
  let onlyRight = 0;
  for (const key of keys) {
    const a = left.map.get(key);
    const b = right.map.get(key);
    if (!a || !b) {
      if (!a) onlyRight++;
      else onlyLeft++;
      const present = a || b;
      rows.push({
        promptId: present.promptId,
        engine: present.engine,
        surface: present.surface,
        country: present.country,
        change: a ? 'only-left' : 'only-right',
      });
      continue;
    }
    const recSame = sameIds(a.recommendations, b.recommendations);
    const mentionDiff = diffList(a.mentions, b.mentions);
    const urlDiff = diffList(a.urls, b.urls);
    const rankChanges = [];
    const leftRank = new Map(a.recommendations.map((r) => [r.id, r.rank]));
    const rightRank = new Map(b.recommendations.map((r) => [r.id, r.rank]));
    for (const id of [...new Set([...leftRank.keys(), ...rightRank.keys()])].sort()) {
      if (leftRank.get(id) !== rightRank.get(id)) {
        rankChanges.push({ id, from: leftRank.has(id) ? leftRank.get(id) : null, to: rightRank.has(id) ? rightRank.get(id) : null });
      }
    }
    const changed = !recSame || mentionDiff.added.length || mentionDiff.removed.length || urlDiff.added.length || urlDiff.removed.length;
    if (!changed) {
      unchanged++;
      continue;
    }
    rows.push({
      promptId: a.promptId,
      engine: a.engine,
      surface: a.surface,
      country: a.country,
      change: 'changed',
      recommendations: {
        from: a.recommendations.map((r) => r.id),
        to: b.recommendations.map((r) => r.id),
        rankChanges,
      },
      mentions: mentionDiff,
      urls: urlDiff,
    });
  }
  return {
    ok: true,
    left: data.left.id || null,
    right: data.right.id || null,
    compared: keys.length,
    unchanged,
    changed: rows.filter((r) => r.change === 'changed').length,
    onlyLeft,
    onlyRight,
    rows,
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
  finish(diffRuns(data));
}

module.exports = { diffRuns };

if (require.main === module) main();
