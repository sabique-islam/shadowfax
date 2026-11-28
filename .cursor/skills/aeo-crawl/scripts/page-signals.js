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

function decode(text) {
  return String(text || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function blocks(html, tag) {
  const re = new RegExp('<' + tag + '\\b[^>]*>([\\s\\S]*?)<\\/' + tag + '>', 'gi');
  const out = [];
  let m;
  while ((m = re.exec(html))) out.push(m[1]);
  return out;
}

function visible(html, opts) {
  let s = String(html || '');
  s = s.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ');
  if (opts.dropScript) s = s.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ');
  if (opts.dropNoscript) s = s.replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ');
  else s = s.replace(/<\/?noscript\b[^>]*>/gi, ' ');
  s = s.replace(/<[^>]+>/g, ' ');
  return decode(s).replace(/\s+/g, ' ').trim();
}

function noJs(html, phrases) {
  const required = (phrases || []).map((p) => String(p));
  const staticText = visible(html, { dropScript: true, dropNoscript: true });
  const withNoscript = visible(html, { dropScript: true, dropNoscript: false });
  const scriptText = blocks(html, 'script').join('\n');
  const rows = required.map((phrase) => {
    const needle = phrase.toLowerCase();
    let where = 'missing';
    if (staticText.toLowerCase().includes(needle)) where = 'static';
    else if (withNoscript.toLowerCase().includes(needle)) where = 'noscript-only';
    else if (scriptText.toLowerCase().includes(needle)) where = 'script-only';
    return { phrase, where };
  });
  const thinStatic = staticText.length < 40 && scriptText.length > staticText.length;
  return {
    ok: rows.every((row) => row.where === 'static') && !thinStatic,
    thinStatic,
    staticLength: staticText.length,
    phrases: rows,
  };
}

function attr(tag, name) {
  const re = new RegExp(name + '\\s*=\\s*("([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i');
  const m = tag.match(re);
  return m ? m[2] || m[3] || m[4] || '' : null;
}

function indexSignals(html) {
  const text = String(html || '');
  const canonicals = [];
  const linkRe = /<link\b[^>]*>/gi;
  let m;
  while ((m = linkRe.exec(text))) {
    const tag = m[0];
    const rel = attr(tag, 'rel');
    if (!rel || !/\bcanonical\b/i.test(rel)) continue;
    canonicals.push(attr(tag, 'href') || '');
  }
  const metas = [];
  const metaRe = /<meta\b[^>]*>/gi;
  while ((m = metaRe.exec(text))) {
    const tag = m[0];
    const name = (attr(tag, 'name') || attr(tag, 'property') || '').toLowerCase();
    if (name !== 'robots' && name !== 'googlebot') continue;
    metas.push({ name, content: (attr(tag, 'content') || '').toLowerCase() });
  }
  const findings = [];
  if (!canonicals.length) findings.push({ kind: 'missing-canonical' });
  if (canonicals.length > 1) findings.push({ kind: 'multiple-canonicals', values: canonicals.slice() });
  for (const href of canonicals) {
    if (!href) findings.push({ kind: 'empty-canonical' });
    else if (href.startsWith('/') || !href.includes('.')) findings.push({ kind: 'relative-canonical', value: href });
  }
  const noindex = metas.some((meta) => /\bnoindex\b/.test(meta.content));
  if (noindex) findings.push({ kind: 'noindex' });
  return {
    ok: !findings.some((f) => f.kind !== 'noindex'),
    noindex,
    canonicals,
    robotsMeta: metas,
    findings,
  };
}

function deadUrls(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const dead = [];
  for (const row of list) {
    if (!row || !row.url) continue;
    const status = Number(row.status);
    if (status === 0 || status >= 400) dead.push({ url: String(row.url), status });
  }
  dead.sort((a, b) => a.url.localeCompare(b.url) || a.status - b.status);
  return { ok: dead.length === 0, dead };
}

function llmsTxt(text) {
  const lines = String(text || '')
    .replace(/^\uFEFF/, '')
    .split(/\n/);
  const content = lines.map((line) => line.trim()).filter((line) => line);
  const errors = [];
  if (!content.length || !content[0].startsWith('# ')) errors.push('missing-h1');
  else if (content.slice(1).some((line) => line.startsWith('# ') && !line.startsWith('## '))) errors.push('extra-h1');
  const h2 = content.filter((line) => line.startsWith('## ')).length;
  const links = [];
  const re = /\[([^\]]+)\]\(([^)]+)\)/g;
  let m;
  const body = String(text || '');
  while ((m = re.exec(body))) {
    const dest = m[2].trim();
    if (!dest) errors.push('empty-link');
    links.push({ title: m[1].trim(), dest });
  }
  return {
    ok: errors.length === 0,
    h1: content[0] && content[0].startsWith('# ') ? content[0].slice(2).trim() : null,
    h2,
    links: links.sort((a, b) => a.dest.localeCompare(b.dest) || a.title.localeCompare(b.title)),
    errors,
  };
}

function pageSignals(input) {
  if (!input || typeof input !== 'object') return { ok: false, error: 'expected an object' };
  const out = { ok: true };
  if (typeof input.html === 'string') {
    out.noJs = noJs(input.html, input.phrases || []);
    out.index = indexSignals(input.html);
    if (!out.noJs.ok || !out.index.ok) out.ok = false;
  }
  if (typeof input.llms === 'string') {
    out.llms = llmsTxt(input.llms);
    if (!out.llms.ok) out.ok = false;
  }
  if (Array.isArray(input.urls)) {
    out.urls = deadUrls(input.urls);
    if (!out.urls.ok) out.ok = false;
  }
  if (!out.noJs && !out.llms && !out.urls) return { ok: false, error: 'html, llms, or urls required' };
  return out;
}

function main() {
  let data;
  try {
    data = JSON.parse(readInput(process.argv[2]));
  } catch (e) {
    finish({ ok: false, error: 'invalid json' });
    return;
  }
  finish(pageSignals(data));
}

module.exports = { noJs, indexSignals, deadUrls, llmsTxt, pageSignals };

if (require.main === module) main();
