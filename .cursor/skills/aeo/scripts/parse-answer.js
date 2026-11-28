#!/usr/bin/env node
'use strict';

const fs = require('fs');
const { parseLocator, hostMatches } = require('./url.js');

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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

const STOP = new Set(
  'best top free pro team plan plans overall option options pick picks winner winners recommend recommended recommendation recommendations alternative alternatives pricing price compare comparison versus for the and with from your our their this that what how why when where who are is it in on at to of a an vs or if be as by not use using used tool tools app apps software platform service services good better great new all any can may just than then into over per its you they them was but so we my me avoid skip without except invoice'.split(
    ' '
  )
);

function brandPhrases(brand) {
  const phrases = [brand.name].concat(brand.aliases || []);
  return phrases
    .map((p) => String(p || '').trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length || a.localeCompare(b));
}

function findPhrase(text, phrase) {
  const re = new RegExp(
    '(^|[^A-Za-z0-9])(' + escapeRe(phrase).replace(/\s+/g, '\\s+') + ')(?=$|[^A-Za-z0-9])',
    'gi'
  );
  const hits = [];
  let m;
  while ((m = re.exec(text))) {
    hits.push({ index: m.index + m[1].length, length: m[2].length, text: m[2] });
    if (m.index === re.lastIndex) re.lastIndex++;
  }
  return hits;
}

function overlaps(a, b) {
  return a.index < b.index + b.length && b.index < a.index + a.length;
}

function collectBrandHits(text, brands) {
  const all = [];
  for (const brand of brands) {
    for (const phrase of brandPhrases(brand)) {
      for (const hit of findPhrase(text, phrase)) {
        all.push({ id: brand.id, index: hit.index, length: hit.length });
      }
    }
  }
  all.sort((a, b) => a.index - b.index || b.length - a.length || a.id.localeCompare(b.id));
  const kept = [];
  for (const hit of all) {
    if (kept.some((k) => overlaps(k, hit))) continue;
    kept.push(hit);
  }
  return kept;
}

function splitSentences(line) {
  const parts = String(line || '')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length ? parts : [];
}

function eligibleSpan(sentence) {
  const neg = /\b(?:not|avoid|skip|without|except)\b/i.exec(sentence);
  if (!neg) return sentence;
  return sentence.slice(0, neg.index);
}

function isPickLine(line) {
  return /^\s*(?:\d+[\.\)]\s+|[-*]\s+)/.test(line);
}

function explicit(span) {
  return /\b(?:i recommend|i'd recommend|i would recommend|i would choose|i'd choose|go with|top pick is|winner is|best(?:\s+[\w-]+){0,4}\s+is)\b/i.test(
    span
  );
}

function resolveBrand(name, brands) {
  const want = String(name || '').trim().toLowerCase();
  if (!want) return null;
  for (const brand of brands) {
    for (const phrase of brandPhrases(brand)) {
      if (phrase.toLowerCase() === want) return brand;
    }
  }
  return null;
}

function discoverNames(text, brands, ignore) {
  const hits = collectBrandHits(text, brands);
  const ignored = new Set((ignore || []).map((s) => String(s).toLowerCase()));
  const re = /\b[A-Z][a-zA-Z0-9]{2,}(?:\s+[A-Z][a-zA-Z0-9]{2,}){0,2}\b/g;
  const found = [];
  let m;
  while ((m = re.exec(text))) {
    const name = m[0];
    const span = { index: m.index, length: name.length };
    if (hits.some((h) => overlaps(h, span))) continue;
    const words = name.split(/\s+/);
    if (words.every((w) => STOP.has(w.toLowerCase()) || ignored.has(w.toLowerCase()))) continue;
    if (words.length === 1 && (words[0].length < 4 || STOP.has(words[0].toLowerCase()))) continue;
    if (ignored.has(name.toLowerCase())) continue;
    found.push(name);
  }
  return found;
}

function parseAnswer(input) {
  if (!input || typeof input !== 'object') return { ok: false, error: 'expected an object' };
  const answer = String(input.answer || '');
  const brands = Array.isArray(input.brands) ? input.brands : null;
  if (!brands || !brands.length) return { ok: false, error: 'brands required' };
  if (!answer.trim()) return { ok: false, error: 'answer required' };
  for (const brand of brands) {
    if (!brand || !brand.id || !brand.name) return { ok: false, error: 'each brand needs id and name' };
  }

  const ignore = []
    .concat(input.ignore || [])
    .concat(String(input.category || '').split(/\s+/))
    .filter(Boolean);

  const mentionHits = collectBrandHits(answer, brands);
  const mentions = [];
  const byId = new Map();
  for (const hit of mentionHits) {
    if (!byId.has(hit.id)) byId.set(hit.id, { id: hit.id, count: 0, firstIndex: hit.index });
    const row = byId.get(hit.id);
    row.count++;
    if (hit.index < row.firstIndex) row.firstIndex = hit.index;
  }
  for (const row of byId.values()) mentions.push(row);
  mentions.sort((a, b) => a.id.localeCompare(b.id));

  const citations = [];
  const citeMap = new Map();
  const rawCitations = Array.isArray(input.citations) ? input.citations : [];
  for (const raw of rawCitations) {
    const loc = parseLocator(raw);
    if (!loc) continue;
    for (const brand of brands) {
      const domains = brand.domains || [];
      if (!domains.some((d) => hostMatches(loc.host, d))) continue;
      if (!citeMap.has(brand.id)) citeMap.set(brand.id, new Set());
      citeMap.get(brand.id).add(loc.key);
    }
  }
  for (const [id, set] of citeMap) {
    citations.push({ id, urls: [...set].sort() });
  }
  citations.sort((a, b) => a.id.localeCompare(b.id));

  const labeled = Array.isArray(input.labeled) ? input.labeled : null;
  const recommendations = [];
  const discovered = [];
  const seenDiscovered = new Set();

  function addDiscovered(name, via) {
    const clean = String(name || '').replace(/\s+/g, ' ').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seenDiscovered.has(key)) return;
    if (resolveBrand(clean, brands)) return;
    seenDiscovered.add(key);
    discovered.push({ name: clean, via });
  }

  if (labeled) {
    const seen = new Set();
    for (const name of labeled) {
      const brand = resolveBrand(name, brands);
      if (brand) {
        if (seen.has(brand.id)) continue;
        seen.add(brand.id);
        recommendations.push({ id: brand.id, rank: recommendations.length + 1, via: 'labeled' });
      } else addDiscovered(name, 'labeled');
    }
  } else {
    const lines = answer.split(/\n+/);
    let cursor = 0;
    const picked = new Map();
    for (const line of lines) {
      const lineStart = answer.indexOf(line, cursor);
      const start = lineStart === -1 ? cursor : lineStart;
      cursor = start + line.length;
      const pick = isPickLine(line);
      for (const sentence of splitSentences(line)) {
        const local = line.indexOf(sentence);
        const sentenceStart = start + (local === -1 ? 0 : local);
        const span = eligibleSpan(sentence);
        if (!span.trim()) continue;
        if (!pick && !explicit(span)) continue;
        const hits = collectBrandHits(span, brands);
        for (const hit of hits) {
          const index = sentenceStart + hit.index;
          const via = pick ? 'list' : 'sentence';
          const prev = picked.get(hit.id);
          if (!prev || index < prev.index) picked.set(hit.id, { id: hit.id, index, via });
        }
        for (const name of discoverNames(span, brands, ignore)) addDiscovered(name, pick ? 'list' : 'sentence');
      }
    }
    const ordered = [...picked.values()].sort((a, b) => a.index - b.index || a.id.localeCompare(b.id));
    ordered.forEach((row, i) => {
      recommendations.push({ id: row.id, rank: i + 1, via: row.via });
    });
  }

  discovered.sort((a, b) => a.name.localeCompare(b.name) || a.via.localeCompare(b.via));

  return {
    ok: true,
    promptId: input.promptId || null,
    branded: Boolean(input.branded),
    engine: input.engine ? String(input.engine).toLowerCase() : null,
    surface: input.surface ? String(input.surface).toLowerCase() : null,
    country: input.country || null,
    mentions,
    citations,
    recommendations,
    discovered,
  };
}

function main() {
  const raw = readInput(process.argv[2]);
  let data;
  try {
    data = JSON.parse(raw);
  } catch (e) {
    finish({ ok: false, error: 'invalid json' });
    return;
  }
  finish(parseAnswer(data));
}

module.exports = { parseAnswer, findPhrase, collectBrandHits };

if (require.main === module) main();
