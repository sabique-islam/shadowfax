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

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function codeSpans(text) {
  const spans = [];
  const fence = /```[^\n]*\n([\s\S]*?)```/g;
  let m;
  while ((m = fence.exec(text))) spans.push(m[1]);
  const inline = /`([^`\n]+)`/g;
  while ((m = inline.exec(text))) spans.push(m[1]);
  return spans.join('\n');
}

function scanDocs(input) {
  const manifest = input && input.manifest;
  const docs = input && input.docs;
  if (!manifest || !manifest.package || !manifest.version) return { ok: false, error: 'manifest.package and manifest.version required' };
  if (!Array.isArray(docs)) return { ok: false, error: 'docs required' };
  const pkg = String(manifest.package);
  const version = String(manifest.version);
  const deprecated = (manifest.deprecated || []).map((row) => ({
    symbol: String(row.symbol || ''),
    replacement: row.replacement ? String(row.replacement) : null,
    since: row.since ? String(row.since) : null,
  })).filter((row) => row.symbol);
  const findings = [];
  const pin = new RegExp(escapeRe(pkg) + '@(\\d+\\.\\d+\\.\\d+)', 'g');
  const field = new RegExp('["\']' + escapeRe(pkg) + '["\']\\s*:\\s*["\'](\\^|~)?(\\d+\\.\\d+\\.\\d+)', 'g');
  for (const doc of docs) {
    if (!doc || !doc.path) return { ok: false, error: 'each doc needs a path' };
    if (input.manifestPath && doc.path === input.manifestPath) continue;
    const code = codeSpans(String(doc.text || ''));
    for (const re of [pin, field]) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(code))) {
        const found = m[m.length - 1];
        if (found !== version) {
          findings.push({ path: doc.path, kind: 'version', found, expected: version, snippet: m[0] });
        }
      }
    }
    for (const item of deprecated) {
      const re = new RegExp('(^|[^A-Za-z0-9_])' + escapeRe(item.symbol) + '(?=$|[^A-Za-z0-9_])');
      if (re.test(code)) {
        findings.push({
          path: doc.path,
          kind: 'deprecated',
          symbol: item.symbol,
          replacement: item.replacement,
          since: item.since,
        });
      }
    }
  }
  findings.sort((a, b) => a.path.localeCompare(b.path) || a.kind.localeCompare(b.kind) || String(a.symbol || a.found).localeCompare(String(b.symbol || b.found)));
  return { ok: findings.length === 0, findings };
}

function main() {
  let data;
  try {
    data = JSON.parse(readInput(process.argv[2]));
  } catch (e) {
    finish({ ok: false, error: 'invalid json' });
    return;
  }
  const result = scanDocs(data);
  const text = JSON.stringify(result, null, 2);
  if (result.error) {
    console.error(text);
    process.exit(1);
  }
  console.log(text);
  if (!result.ok) process.exit(1);
}

module.exports = { scanDocs };

if (require.main === module) main();
