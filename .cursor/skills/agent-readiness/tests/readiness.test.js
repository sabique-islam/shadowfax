#!/usr/bin/env node
'use strict';

const assert = require('assert');
const { scanDocs } = require('../scripts/stale-docs.js');
const { validateHarness, gradeResults } = require('../scripts/harness.js');

const scan = scanDocs({
  manifest: {
    package: 'northstar',
    version: '3.2.1',
    deprecated: [{ symbol: 'createInvoice', replacement: 'invoices.create', since: '3.0.0' }],
  },
  manifestPath: 'package.json',
  docs: [
    {
      path: 'docs/send.md',
      text: 'Call `createInvoice()` from the old guide.\n\n```js\nimport { invoices } from "northstar"\nawait invoices.create()\n```\n\nInstall with `northstar@1.4.0`.\n',
    },
    { path: 'package.json', text: '{ "northstar": "1.4.0" }' },
  ],
});
assert.strictEqual(scan.ok, false);
assert.ok(scan.findings.some((f) => f.kind === 'deprecated' && f.symbol === 'createInvoice' && f.replacement === 'invoices.create'));
assert.ok(scan.findings.some((f) => f.kind === 'version' && f.found === '1.4.0' && f.path === 'docs/send.md'));
assert.ok(!scan.findings.some((f) => f.path === 'package.json'));

const current = scanDocs({
  manifest: { package: 'northstar', version: '3.2.1', deprecated: [{ symbol: 'createInvoice' }] },
  docs: [{ path: 'docs/send.md', text: '```js\nimport { invoices } from "northstar@3.2.1"\nawait invoices.create()\n```' }],
});
assert.strictEqual(current.ok, true);

const harness = validateHarness({
  product: 'Northstar',
  docsRevision: '2026-11-01',
  tasks: [
    {
      id: 'install-send',
      agent: 'cursor',
      goal: 'Install the SDK using only the docs and send a test invoice.',
      allowedInputs: ['docs'],
      successCheck: 'The command exits 0 and prints an invoice id.',
      mustNot: ['guess an endpoint that is not in the docs'],
    },
  ],
});
assert.strictEqual(harness.ok, true);

const loose = validateHarness({
  product: 'Northstar',
  docsRevision: '2026-11-01',
  tasks: [{ id: 'x', agent: 'other', goal: 'install', allowedInputs: ['memory'], successCheck: '', mustNot: [] }],
});
assert.strictEqual(loose.ok, false);
assert.ok(loose.errors.includes('docs-only:x'));
assert.ok(loose.errors.includes('agent-name:x'));

const grade = gradeResults(
  {
    product: 'Northstar',
    docsRevision: '2026-11-01',
    tasks: [
      {
        id: 'install-send',
        agent: 'claude-code',
        goal: 'Install from the docs.',
        allowedInputs: ['docs'],
        successCheck: 'prints an invoice id',
        mustNot: ['invent an auth header'],
      },
    ],
  },
  [{ taskId: 'install-send', installed: true, taskCompleted: false, docsRevision: '2026-11-01', failure: 'auth header name differed from the docs' }]
);
assert.strictEqual(grade.ok, false);
assert.strictEqual(grade.tasks[0].status, 'fail');
assert.strictEqual(grade.tasks[0].docsFault, true);

console.log('ok agent readiness');
