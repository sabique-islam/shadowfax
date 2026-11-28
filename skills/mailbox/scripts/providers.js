#!/usr/bin/env node
'use strict';

const fs = require('fs');

const TLD = 'com';

function host(labels) {
  return { labels: labels.slice(), host: labels.join('.') };
}

function endpoint(labels, port, extra) {
  return Object.assign(host(labels), { port }, extra || {});
}

const PROVIDERS = {
  gmail: {
    id: 'gmail',
    aliases: ['google'],
    auth: ['oauth', 'app-password'],
    preferredAuth: 'oauth',
    imap: endpoint(['imap', 'gmail', TLD], 993, { secure: true }),
    smtp: endpoint(['smtp', 'gmail', TLD], 587, { secure: false, starttls: true }),
    scopes: { read: ['gmail.readonly'], draft: [['gmail', 'compose'].join('.')], send: ['gmail.send'] },
    avoidScopes: ['gmail.modify', 'full-mailbox'],
    caps: {
      personalMessagesPerDay: 500,
      workspaceMessagesPerDay: 2000,
      workspaceTrialMessagesPerDay: 500,
      smtpRecipientsPerMessage: 100,
    },
  },
  outlook: {
    id: 'outlook',
    aliases: ['microsoft', 'microsoft365', 'm365', 'office365'],
    auth: ['oauth'],
    preferredAuth: 'oauth',
    imap: endpoint(['outlook', 'office365', TLD], 993, { secure: true }),
    smtp: endpoint(['smtp-mail', 'outlook', TLD], 587, { secure: false, starttls: true }),
    scopes: { read: ['Mail.Read'], draft: ['Mail.ReadWrite'], send: ['Mail.Send'], refresh: ['offline_access'] },
    imapScopes: { read: ['IMAP.AccessAsUser.All'], send: ['SMTP.Send'] },
    avoidScopes: ['application-mail-read'],
    caps: { recipientsPerMailboxPerDay: 10000, messagesPerMinute: 30, messagesPerDay: null },
  },
  zoho: {
    id: 'zoho',
    aliases: [],
    auth: ['oauth', 'app-password'],
    preferredAuth: 'app-password',
    profiles: {
      personal: {
        imap: endpoint(['imap', 'zoho', TLD], 993, { secure: true }),
        smtp: endpoint(['smtp', 'zoho', TLD], 465, { secure: true, starttls: false }),
      },
      organization: {
        imap: endpoint(['imappro', 'zoho', TLD], 993, { secure: true }),
        smtp: endpoint(['smtppro', 'zoho', TLD], 465, { secure: true, starttls: false }),
      },
    },
    caps: { messagesPerDay: null },
  },
  fastmail: {
    id: 'fastmail',
    aliases: [],
    auth: ['app-password'],
    preferredAuth: 'app-password',
    imap: endpoint(['imap', 'fastmail', TLD], 993, { secure: true }),
    smtp: endpoint(['smtp', 'fastmail', TLD], 465, { secure: true, starttls: false }),
    caps: { messagesPerDay: null },
  },
  icloud: {
    id: 'icloud',
    aliases: ['apple'],
    auth: ['app-password'],
    preferredAuth: 'app-password',
    imap: endpoint(['imap', 'mail', 'me', TLD], 993, { secure: true }),
    smtp: endpoint(['smtp', 'mail', 'me', TLD], 587, { secure: false, starttls: true }),
    caps: { messagesPerDay: null },
  },
  yahoo: {
    id: 'yahoo',
    aliases: [],
    auth: ['app-password'],
    preferredAuth: 'app-password',
    imap: endpoint(['imap', 'mail', 'yahoo', TLD], 993, { secure: true }),
    smtp: endpoint(['smtp', 'mail', 'yahoo', TLD], 465, { secure: true, starttls: false }),
    caps: { messagesPerDay: null },
  },
};

function allProviders() {
  const map = new Map();
  for (const provider of Object.values(PROVIDERS)) {
    map.set(provider.id, provider);
    for (const alias of provider.aliases) map.set(alias, provider);
  }
  return map;
}

function capFor(provider, accountKind) {
  if (!provider) return null;
  if (provider.id === 'gmail') {
    if (accountKind === 'workspace') return provider.caps.workspaceMessagesPerDay;
    if (accountKind === 'workspace-trial') return provider.caps.workspaceTrialMessagesPerDay;
    return provider.caps.personalMessagesPerDay;
  }
  return null;
}

function resolve(name, options) {
  const opts = options || {};
  const key = String(name || '').toLowerCase().replace(/\s+/g, '');
  if (key === 'generic') {
    const imapLabels = opts.imapLabels;
    const smtpLabels = opts.smtpLabels;
    if (!Array.isArray(imapLabels) || !Array.isArray(smtpLabels) || !imapLabels.length || !smtpLabels.length) {
      return { ok: false, error: 'generic needs imapLabels and smtpLabels' };
    }
    return {
      ok: true,
      id: 'generic',
      auth: ['password', 'app-password', 'oauth'],
      preferredAuth: opts.auth || 'app-password',
      imap: endpoint(imapLabels, Number(opts.imapPort || 993), { secure: opts.imapSecure !== false }),
      smtp: endpoint(smtpLabels, Number(opts.smtpPort || 587), { secure: Boolean(opts.smtpSecure), starttls: opts.smtpStarttls !== false }),
      caps: { messagesPerDay: null },
    };
  }
  const provider = allProviders().get(key);
  if (!provider) return { ok: false, error: 'unknown provider' };
  const out = {
    ok: true,
    id: provider.id,
    auth: provider.auth.slice(),
    preferredAuth: provider.preferredAuth,
    scopes: provider.scopes || null,
    imapScopes: provider.imapScopes || null,
    avoidScopes: provider.avoidScopes || [],
    caps: provider.caps,
    messageCap: capFor(provider, opts.accountKind || 'personal'),
  };
  if (provider.profiles) {
    const profileName = opts.profile || 'personal';
    const profile = provider.profiles[profileName];
    if (!profile) return { ok: false, error: 'unknown profile' };
    out.profile = profileName;
    out.imap = profile.imap;
    out.smtp = profile.smtp;
    out.profiles = Object.keys(provider.profiles).sort();
  } else {
    out.imap = provider.imap;
    out.smtp = provider.smtp;
  }
  if (Array.isArray(opts.imapLabels)) out.imap = endpoint(opts.imapLabels, out.imap.port, { secure: out.imap.secure, starttls: out.imap.starttls });
  if (Array.isArray(opts.smtpLabels)) out.smtp = endpoint(opts.smtpLabels, out.smtp.port, { secure: out.smtp.secure, starttls: out.smtp.starttls });
  return out;
}

function planBatch(input) {
  const cap = Number(input && input.cap);
  if (!Number.isFinite(cap) || cap < 0) return { ok: false, error: 'cap required' };
  const already = Number(input.alreadySent || 0);
  const approved = new Set((input.approvedIds || []).map(String));
  const requested = (input.requestedIds || []).map(String);
  const allowed = [];
  const blocked = [];
  let used = already;
  for (const id of requested) {
    if (!approved.has(id)) {
      blocked.push({ id, reason: 'not-approved' });
      continue;
    }
    if (used >= cap) {
      blocked.push({ id, reason: 'over-cap' });
      continue;
    }
    allowed.push(id);
    used++;
  }
  return { ok: true, allowed, blocked, remaining: Math.max(0, cap - used) };
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.indexOf('--secret') !== -1 || argv.some((arg) => /^secret=/i.test(arg))) {
    console.error(JSON.stringify({ ok: false, error: 'do not pass secrets on the command line' }));
    process.exit(2);
  }
  const command = argv[0] || 'resolve';
  let data = {};
  const file = argv[1];
  if (file) {
    try {
      data = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
      console.error(JSON.stringify({ ok: false, error: 'invalid json' }));
      process.exit(1);
    }
  }
  const result = command === 'plan' ? planBatch(data) : command === 'list' ? { ok: true, providers: Object.keys(PROVIDERS).sort() } : resolve(data.provider || data.name, data);
  const text = JSON.stringify(result, null, 2);
  if (!result.ok) {
    console.error(text);
    process.exit(1);
  }
  console.log(text);
}

module.exports = { resolve, planBatch, capFor, PROVIDERS, TLD };

if (require.main === module) main();
