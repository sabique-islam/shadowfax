#!/usr/bin/env node
'use strict';

const fs = require('fs');

function round4(n) {
  if (n === null || n === undefined || Number.isNaN(n)) return null;
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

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

function readingKey(row) {
  return [row.promptId, row.engine || '', row.surface || '', row.country || ''].join('|');
}

function idsFrom(list, field) {
  const out = [];
  for (const item of list || []) {
    if (!item) continue;
    const id = typeof item === 'string' ? item : item[field] || item.id;
    if (id) out.push(String(id));
  }
  return out;
}

function prepare(data) {
  const readings = Array.isArray(data.readings) ? data.readings : null;
  if (!readings) return { ok: false, error: 'readings required' };
  const us = data.us ? String(data.us) : null;
  const kept = [];
  const droppedDuplicates = [];
  const seen = new Set();
  for (const row of readings) {
    if (!row || !row.promptId) return { ok: false, error: 'each reading needs a promptId' };
    const key = readingKey(row);
    if (seen.has(key)) {
      droppedDuplicates.push(key);
      continue;
    }
    seen.add(key);
    kept.push({
      promptId: String(row.promptId),
      branded: Boolean(row.branded),
      engine: row.engine ? String(row.engine).toLowerCase() : '',
      surface: row.surface ? String(row.surface).toLowerCase() : '',
      country: row.country ? String(row.country) : '',
      recommendations: idsFrom(row.recommendations, 'id').map((id, i) => {
        const src = (row.recommendations || [])[i];
        const rank = src && src.rank ? Number(src.rank) : i + 1;
        return { id, rank };
      }),
      mentions: [...new Set(idsFrom(row.mentions, 'id'))],
      citations: [...new Set(idsFrom(row.citations, 'id'))],
    });
  }
  const brandIds = new Set();
  for (const row of kept) {
    for (const id of row.mentions) brandIds.add(id);
    for (const id of row.citations) brandIds.add(id);
    for (const rec of row.recommendations) brandIds.add(rec.id);
  }
  for (const id of data.brandIds || []) brandIds.add(String(id));
  if (us) brandIds.add(us);
  return { ok: true, us, kept, droppedDuplicates: [...new Set(droppedDuplicates)].sort(), brandIds: [...brandIds].sort() };
}

function groupStats(rows, brandIds) {
  const discovery = rows.filter((r) => !r.branded);
  const withRecommendation = discovery.filter((r) => r.recommendations.length > 0);
  const zero = discovery.filter((r) => r.recommendations.length === 0);
  const brands = brandIds.map((id) => {
    const mentioned = discovery.filter((r) => r.mentions.includes(id));
    const cited = discovery.filter((r) => r.citations.includes(id));
    const recommended = discovery.filter((r) => r.recommendations.some((rec) => rec.id === id));
    const ranks = recommended.map((r) => r.recommendations.find((rec) => rec.id === id).rank);
    const points = ranks.reduce((sum, rank) => sum + (rank > 0 ? 1 / rank : 0), 0);
    const n = discovery.length;
    const denom = withRecommendation.length;
    return {
      id,
      mentions: mentioned.length,
      mentionRate: n ? round4(mentioned.length / n) : null,
      citations: cited.length,
      citationRate: n ? round4(cited.length / n) : null,
      recommendations: recommended.length,
      recommendationRate: n ? round4(recommended.length / n) : null,
      presenceShare: denom ? round4(recommended.length / denom) : null,
      meanRank: ranks.length ? round4(ranks.reduce((a, b) => a + b, 0) / ranks.length) : null,
      weightedPoints: round4(points),
      _points: points,
    };
  });
  const pointSum = brands.reduce((sum, b) => sum + b._points, 0);
  for (const brand of brands) {
    brand.weightedShare = pointSum ? round4(brand._points / pointSum) : null;
    delete brand._points;
  }
  brands.sort((a, b) => {
    const ap = a.presenceShare === null ? -1 : a.presenceShare;
    const bp = b.presenceShare === null ? -1 : b.presenceShare;
    if (bp !== ap) return bp - ap;
    const aw = a.weightedShare === null ? -1 : a.weightedShare;
    const bw = b.weightedShare === null ? -1 : b.weightedShare;
    if (bw !== aw) return bw - aw;
    return a.id.localeCompare(b.id);
  });
  return {
    readings: discovery.length,
    excludedBranded: rows.length - discovery.length,
    withRecommendation: withRecommendation.length,
    zeroRecommendation: zero.length,
    zeroPromptIds: [...new Set(zero.map((r) => r.promptId))].sort(),
    brands,
  };
}

function shareOfVoice(data) {
  const ready = prepare(data);
  if (!ready.ok) return ready;
  const buckets = new Map();
  buckets.set('all', ready.kept);
  const add = (prefix, value, row) => {
    if (!value) return;
    const key = prefix + ':' + value;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(row);
  };
  for (const row of ready.kept) {
    add('engine', row.engine, row);
    add('surface', row.surface, row);
    add('country', row.country, row);
  }
  const keys = [...buckets.keys()].sort((a, b) => {
    if (a === 'all') return -1;
    if (b === 'all') return 1;
    return a.localeCompare(b);
  });
  const groups = keys.map((key) => Object.assign({ key }, groupStats(buckets.get(key), ready.brandIds)));
  const surfaces = [...new Set(ready.kept.filter((r) => !r.branded).map((r) => r.surface).filter(Boolean))].sort();
  function score(groupKey) {
    const group = groups.find((g) => g.key === groupKey);
    if (!group || !ready.us) return null;
    const brand = group.brands.find((b) => b.id === ready.us);
    return brand ? brand.presenceShare : null;
  }
  return {
    ok: true,
    unit: 'reading',
    us: ready.us,
    discoveryExcludesBranded: true,
    droppedDuplicates: ready.droppedDuplicates,
    mixedSurfaces: surfaces.length > 1,
    surfaces,
    discoveryScore: {
      all: score('all'),
      bySurface: Object.fromEntries(surfaces.map((s) => [s, score('surface:' + s)])),
    },
    groups,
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
  finish(shareOfVoice(data));
}

module.exports = { shareOfVoice, round4 };

if (require.main === module) main();
