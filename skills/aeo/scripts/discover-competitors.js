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

function discoverCompetitors(data) {
  const readings = Array.isArray(data && data.readings) ? data.readings : null;
  if (!readings) return { ok: false, error: 'readings required' };
  const known = new Set((data.knownIds || []).map(String));
  const map = new Map();
  for (const row of readings) {
    const branded = Boolean(row && row.branded);
    const names = [];
    for (const item of (row && row.discovered) || []) {
      const name = String((item && item.name) || item || '').replace(/\s+/g, ' ').trim();
      if (!name) continue;
      names.push({ name, via: (item && item.via) || 'unknown' });
    }
    for (const rec of (row && row.recommendations) || []) {
      if (rec && rec.name && !rec.id) names.push({ name: String(rec.name).trim(), via: 'recommendation' });
      if (rec && rec.id && !known.has(String(rec.id)) && rec.name) {
        names.push({ name: String(rec.name).trim(), via: 'recommendation' });
      }
    }
    const seenHere = new Set();
    for (const item of names) {
      const key = item.name.toLowerCase();
      if (seenHere.has(key)) continue;
      seenHere.add(key);
      if (!map.has(key)) {
        map.set(key, {
          name: item.name,
          readings: 0,
          discoveryReadings: 0,
          sources: new Set(),
        });
      }
      const rowOut = map.get(key);
      if (item.name.length > rowOut.name.length) rowOut.name = item.name;
      rowOut.readings++;
      if (!branded) rowOut.discoveryReadings++;
      rowOut.sources.add(item.via);
    }
  }
  const competitors = [...map.values()]
    .map((row) => ({
      name: row.name,
      readings: row.readings,
      discoveryReadings: row.discoveryReadings,
      sources: [...row.sources].sort(),
    }))
    .sort((a, b) => b.discoveryReadings - a.discoveryReadings || b.readings - a.readings || a.name.localeCompare(b.name));
  return { ok: true, competitors };
}

function main() {
  let data;
  try {
    data = JSON.parse(readInput(process.argv[2]));
  } catch (e) {
    finish({ ok: false, error: 'invalid json' });
    return;
  }
  finish(discoverCompetitors(data));
}

module.exports = { discoverCompetitors };

if (require.main === module) main();
