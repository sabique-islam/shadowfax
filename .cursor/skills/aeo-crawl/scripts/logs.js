#!/usr/bin/env node
'use strict';

const fs = require('fs');
const { CRAWLERS } = require('./robots.js');

const TOKENS = CRAWLERS.map((row) => row.token).sort((a, b) => b.length - a.length || a.localeCompare(b));

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchToken(ua) {
  const text = String(ua || '');
  for (const token of TOKENS) {
    const re = new RegExp('(^|[^A-Za-z0-9])' + escapeRe(token) + '(?=$|[^A-Za-z0-9])', 'i');
    if (re.test(text)) return CRAWLERS.find((row) => row.token === token);
  }
  return null;
}

function parseCombined(line) {
  const m = String(line).match(/^(\S+) \S+ \S+ \[([^\]]+)\] "([A-Z]+) (\S+)" (\d+) \S+ "[^"]*" "([^"]*)"/);
  if (!m) return null;
  return { ts: m[2], method: m[3], path: m[4].split('?')[0], status: Number(m[5]), ua: m[6] };
}

function parseLine(line) {
  const trimmed = String(line || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('{')) {
    try {
      const row = JSON.parse(trimmed);
      if (!row || !row.ua || !row.path) return { error: true };
      return {
        ts: row.ts || '',
        method: row.method || '',
        path: String(row.path).split('?')[0],
        status: Number(row.status),
        ua: String(row.ua),
      };
    } catch (e) {
      return { error: true };
    }
  }
  return parseCombined(trimmed) || { error: true };
}

function analyze(input) {
  const lines = Array.isArray(input)
    ? input
    : Array.isArray(input && input.lines)
      ? input.lines
      : String((input && input.text) || '')
          .split(/\n/)
          .filter((line) => line.trim());
  if (!lines.length) return { ok: false, error: 'lines required' };
  const bots = new Map();
  const unmatched = new Map();
  let parsed = 0;
  let unparsed = 0;
  for (const line of lines) {
    const row = typeof line === 'object' && line && line.ua ? line : parseLine(line);
    if (!row || row.error) {
      unparsed++;
      continue;
    }
    parsed++;
    const status = String(row.status);
    const bot = matchToken(row.ua);
    if (!bot) {
      const key = row.ua;
      if (!unmatched.has(key)) unmatched.set(key, 0);
      unmatched.set(key, unmatched.get(key) + 1);
      continue;
    }
    if (!bots.has(bot.token)) {
      bots.set(bot.token, { token: bot.token, kind: bot.kind, hits: 0, statuses: {}, paths: new Map() });
    }
    const slot = bots.get(bot.token);
    slot.hits++;
    slot.statuses[status] = (slot.statuses[status] || 0) + 1;
    if (!slot.paths.has(row.path)) slot.paths.set(row.path, { path: row.path, hits: 0, statuses: {} });
    const path = slot.paths.get(row.path);
    path.hits++;
    path.statuses[status] = (path.statuses[status] || 0) + 1;
  }
  const botRows = [...bots.values()]
    .map((slot) => ({
      token: slot.token,
      kind: slot.kind,
      hits: slot.hits,
      statuses: sortObject(slot.statuses),
      paths: [...slot.paths.values()].sort((a, b) => b.hits - a.hits || a.path.localeCompare(b.path)),
    }))
    .sort((a, b) => a.token.localeCompare(b.token));
  const unmatchedRows = [...unmatched.entries()]
    .map(([ua, hits]) => ({ ua, hits }))
    .sort((a, b) => b.hits - a.hits || a.ua.localeCompare(b.ua));
  return {
    ok: true,
    parsed,
    unparsed,
    matched: botRows.reduce((sum, row) => sum + row.hits, 0),
    unmatched: unmatchedRows.reduce((sum, row) => sum + row.hits, 0),
    bots: botRows,
    unmatchedAgents: unmatchedRows,
  };
}

function sortObject(obj) {
  const out = {};
  for (const key of Object.keys(obj).sort()) out[key] = obj[key];
  return out;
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

function main() {
  let data;
  try {
    data = JSON.parse(readInput(process.argv[2]));
  } catch (e) {
    finish({ ok: false, error: 'invalid json' });
    return;
  }
  finish(analyze(data));
}

module.exports = { analyze, matchToken, parseCombined };

if (require.main === module) main();
