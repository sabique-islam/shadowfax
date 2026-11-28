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

function urlsFromReading(row) {
  const out = [];
  if (Array.isArray(row.urls)) out.push(...row.urls);
  for (const cite of row.citations || []) {
    if (!cite) continue;
    if (typeof cite === 'string') out.push(cite);
    else if (Array.isArray(cite.urls)) out.push(...cite.urls);
    else if (cite.url) out.push(cite.url);
  }
  return out;
}

function aggregateCitations(data) {
  const readings = Array.isArray(data && data.readings) ? data.readings : null;
  const loose = Array.isArray(data && data.urls) ? data.urls : [];
  if (!readings && !loose.length) return { ok: false, error: 'readings or urls required' };
  const urlMap = new Map();
  const domainMap = new Map();
  let skipped = 0;

  function add(raw, meta) {
    const loc = parseLocator(raw);
    if (!loc) {
      skipped++;
      return;
    }
    if (!urlMap.has(loc.key)) {
      urlMap.set(loc.key, { url: loc.key, count: 0, engines: new Set(), promptIds: new Set() });
    }
    const url = urlMap.get(loc.key);
    url.count++;
    if (meta.engine) url.engines.add(meta.engine);
    if (meta.promptId) url.promptIds.add(meta.promptId);
    if (!domainMap.has(loc.host)) {
      domainMap.set(loc.host, { domain: loc.host, count: 0, urls: new Set(), engines: new Set() });
    }
    const domain = domainMap.get(loc.host);
    domain.count++;
    domain.urls.add(loc.key);
    if (meta.engine) domain.engines.add(meta.engine);
  }

  for (const raw of loose) add(raw, {});
  for (const row of readings || []) {
    const meta = {
      engine: row && row.engine ? String(row.engine).toLowerCase() : '',
      promptId: row && row.promptId ? String(row.promptId) : '',
    };
    const seen = new Set();
    for (const raw of urlsFromReading(row || {})) {
      const loc = parseLocator(raw);
      const key = loc ? loc.key : '';
      if (key && seen.has(key)) continue;
      if (key) seen.add(key);
      add(raw, meta);
    }
  }

  const urls = [...urlMap.values()]
    .map((row) => ({
      url: row.url,
      count: row.count,
      engines: [...row.engines].filter(Boolean).sort(),
      promptIds: [...row.promptIds].filter(Boolean).sort(),
    }))
    .sort((a, b) => b.count - a.count || a.url.localeCompare(b.url));
  const domains = [...domainMap.values()]
    .map((row) => ({
      domain: row.domain,
      count: row.count,
      urls: row.urls.size,
      engines: [...row.engines].filter(Boolean).sort(),
    }))
    .sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain));
  return { ok: true, skipped, urls, domains };
}

function main() {
  let data;
  try {
    data = JSON.parse(readInput(process.argv[2]));
  } catch (e) {
    finish({ ok: false, error: 'invalid json' });
    return;
  }
  finish(aggregateCitations(data));
}

module.exports = { aggregateCitations };

if (require.main === module) main();
