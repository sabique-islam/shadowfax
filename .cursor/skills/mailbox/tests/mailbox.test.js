#!/usr/bin/env node
'use strict';

const assert = require('assert');
const { spawnSync } = require('child_process');
const path = require('path');
const { resolve, planBatch, capFor } = require('../scripts/providers.js');
const { checkConnection, scriptedTransport } = require('../scripts/check-connection.js');

const gmail = resolve('google', { accountKind: 'personal' });
assert.strictEqual(gmail.ok, true);
assert.strictEqual(gmail.id, 'gmail');
assert.deepStrictEqual(gmail.imap.labels, ['imap', 'gmail', 'com']);
assert.strictEqual(gmail.imap.port, 993);
assert.strictEqual(gmail.imap.secure, true);
assert.deepStrictEqual(gmail.smtp.labels, ['smtp', 'gmail', 'com']);
assert.strictEqual(gmail.smtp.port, 587);
assert.strictEqual(gmail.smtp.starttls, true);
assert.deepStrictEqual(gmail.scopes.read, ['gmail.readonly']);
assert.ok(gmail.avoidScopes.includes('full-mailbox'));
assert.strictEqual(gmail.messageCap, 500);
assert.strictEqual(capFor({ id: 'gmail', caps: gmail.caps }, 'workspace'), 2000);

const outlook = resolve('microsoft365');
assert.strictEqual(outlook.id, 'outlook');
assert.deepStrictEqual(outlook.imap.labels, ['outlook', 'office365', 'com']);
assert.deepStrictEqual(outlook.smtp.labels, ['smtp-mail', 'outlook', 'com']);
assert.strictEqual(outlook.messageCap, null);
assert.ok(outlook.scopes.send.includes('Mail.Send'));

const zoho = resolve('zoho', { profile: 'organization' });
assert.deepStrictEqual(zoho.imap.labels, ['imappro', 'zoho', 'com']);
assert.deepStrictEqual(zoho.smtp.labels, ['smtppro', 'zoho', 'com']);

const fastmail = resolve('fastmail');
assert.deepStrictEqual(fastmail.imap.labels, ['imap', 'fastmail', 'com']);
assert.strictEqual(fastmail.smtp.port, 465);
assert.strictEqual(fastmail.preferredAuth, 'app-password');

const icloud = resolve('icloud');
assert.deepStrictEqual(icloud.imap.labels, ['imap', 'mail', 'me', 'com']);
assert.strictEqual(icloud.smtp.port, 587);

const yahoo = resolve('yahoo');
assert.deepStrictEqual(yahoo.imap.labels, ['imap', 'mail', 'yahoo', 'com']);
assert.strictEqual(yahoo.smtp.port, 465);

const generic = resolve('generic', { imapLabels: ['mail', 'example', 'test'], smtpLabels: ['mail', 'example', 'test'] });
assert.strictEqual(generic.ok, true);
assert.strictEqual(resolve('generic').ok, false);
assert.strictEqual(resolve('no-such-provider').ok, false);

const batch = planBatch({ cap: 2, alreadySent: 1, approvedIds: ['d1', 'd2'], requestedIds: ['d2', 'd3', 'd1'] });
assert.deepStrictEqual(batch.allowed, ['d2']);
assert.deepStrictEqual(batch.blocked, [
  { id: 'd3', reason: 'not-approved' },
  { id: 'd1', reason: 'over-cap' },
]);
assert.strictEqual(planBatch({ requestedIds: ['d1'] }).ok, false);

async function main() {
  const secret = 's3cret-token';
  const transport = scriptedTransport(['* OK ready', 'A1 OK authenticated', 'A2 OK bye']);
  const report = await checkConnection({
    provider: 'fastmail',
    protocol: 'imap',
    auth: 'app-password',
    username: 'founder@mailbox.test',
    secret,
    transport,
  });
  assert.strictEqual(report.ok, true);
  assert.deepStrictEqual(report.steps.map((step) => step.step), ['greeting', 'auth', 'quit']);
  assert.ok(transport.sent[0].includes(secret));
  assert.ok(!JSON.stringify(report).includes(secret));

  const leaking = scriptedTransport(['* OK ready'], { failOn: 'A1', secretEcho: secret });
  const failed = await checkConnection({
    provider: 'yahoo',
    protocol: 'imap',
    auth: 'app-password',
    secret,
    transport: leaking,
  });
  assert.strictEqual(failed.ok, false);
  assert.ok(failed.error.includes('[redacted]'));
  assert.ok(!JSON.stringify(failed).includes(secret));

  const smtp = scriptedTransport(['220 ready', '250 hello', '235 go', '221 bye']);
  const sent = await checkConnection({
    provider: 'icloud',
    protocol: 'smtp',
    auth: 'oauth',
    secret,
    transport: smtp,
  });
  assert.strictEqual(sent.ok, true);
  assert.ok(smtp.sent.some((line) => line.includes('XOAUTH2')));
  assert.ok(!JSON.stringify(sent).includes(secret));

  const cli = spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'providers.js'), '--secret', secret], {
    encoding: 'utf8',
  });
  assert.strictEqual(cli.status, 2);
  assert.ok(!String(cli.stdout).includes(secret));
  assert.ok(!String(cli.stderr).includes(secret));

  const live = spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'check-connection.js')], { encoding: 'utf8' });
  assert.strictEqual(live.status, 2);
  assert.ok(!String(live.stderr).includes(secret));

  console.log('ok mailbox');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
