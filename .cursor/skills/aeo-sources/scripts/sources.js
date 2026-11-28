#!/usr/bin/env node
'use strict';

const fs = require('fs');
const { parseLocator } = require('../../aeo/scripts/url.js');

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

const ROUNDUP = /\b(best|alternatives|versus|vs|compare|comparison|roundup|top\s+\d+)\b/i;

function roleFor(page, hostRoles, owned) {
  const loc = parseLocator(page.url);
  if (!loc) return { role: 'unknown', host: '' };
  if (owned.some((domain) => loc.host === domain || loc.host.endsWith('.' + domain))) return { role: 'owned', host: loc.host };
  if (hostRoles[loc.host]) return { role: hostRoles[loc.host], host: loc.host };
  const blob = (page.title || '') + ' ' + loc.path;
  if (ROUNDUP.test(blob)) return { role: 'roundup', host: loc.host };
  return { role: 'other', host: loc.host };
}

function classify(input) {
  const pages = Array.isArray(input && input.pages) ? input.pages : null;
  if (!pages) return { ok: false, error: 'pages required' };
  const owned = (input.ownedDomains || []).map((d) => String(d).toLowerCase());
  const hostRoles = {};
  for (const [host, role] of Object.entries(input.hostRoles || {})) hostRoles[String(host).toLowerCase()] = role;
  const domainMap = new Map();
  const classified = [];
  for (const page of pages) {
    if (!page || !page.url) return { ok: false, error: 'each page needs a url' };
    const found = roleFor(page, hostRoles, owned);
    const count = Number(page.count || 1);
    const row = {
      url: page.url,
      title: page.title || '',
      host: found.host,
      role: found.role,
      count,
      mentionsUs: Boolean(page.mentionsUs),
      recommendedUs: Boolean(page.recommendedUs),
      author: page.author || null,
      stale: Boolean(page.stale),
    };
    classified.push(row);
    if (!domainMap.has(found.host || 'unknown')) {
      domainMap.set(found.host || 'unknown', { domain: found.host || 'unknown', role: found.role, count: 0, urls: 0 });
    }
    const domain = domainMap.get(found.host || 'unknown');
    domain.count += count;
    domain.urls++;
  }
  const domains = [...domainMap.values()].sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain));
  const citedWithoutRecommendation = classified
    .filter((page) => page.role === 'owned' && page.count > 0 && !page.recommendedUs)
    .map((page) => page.url)
    .sort();
  const outreach = classified
    .filter((page) => page.role === 'roundup' || page.role === 'review')
    .map((page) => ({
      url: page.url,
      title: page.title,
      author: page.author,
      ask: page.mentionsUs || page.stale ? 'correct' : 'consider',
    }))
    .sort((a, b) => a.url.localeCompare(b.url));
  return { ok: true, domains, citedWithoutRecommendation, outreach };
}

function main() {
  let data;
  try {
    data = JSON.parse(readInput(process.argv[2]));
  } catch (e) {
    finish({ ok: false, error: 'invalid json' });
    return;
  }
  finish(classify(data));
}

module.exports = { classify };

if (require.main === module) main();
