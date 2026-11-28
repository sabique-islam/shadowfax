#!/usr/bin/env node
'use strict';

const { resolve } = require('./providers.js');

function forms(secret) {
  if (!secret) return [];
  const raw = String(secret);
  const out = new Set([raw]);
  if (raw.length >= 1) out.add(Buffer.from(raw).toString('base64'));
  return [...out].filter((value) => value.length >= 4);
}

function redact(text, secret) {
  let out = String(text || '');
  for (const form of forms(secret).sort((a, b) => b.length - a.length)) {
    out = out.split(form).join('[redacted]');
  }
  return out;
}

function assertClean(report, secret) {
  const dumped = JSON.stringify(report);
  for (const form of forms(secret)) {
    if (dumped.includes(form)) {
      const error = new Error('report leaked a secret');
      error.clean = true;
      throw error;
    }
  }
}

async function checkConnection(input) {
  const secret = input && input.secret ? String(input.secret) : '';
  const providerName = input && input.provider;
  const protocol = input && input.protocol === 'smtp' ? 'smtp' : 'imap';
  const resolved = input && input.endpoint ? { ok: true, id: providerName || 'generic', imap: input.endpoint, smtp: input.endpoint, preferredAuth: input.auth } : resolve(providerName, input || {});
  if (!resolved.ok) return { ok: false, error: resolved.error };
  const auth = input.auth || resolved.preferredAuth;
  const endpoint = protocol === 'smtp' ? resolved.smtp : resolved.imap;
  const report = {
    ok: false,
    provider: resolved.id,
    protocol,
    auth,
    hostLabels: endpoint.labels.slice(),
    port: endpoint.port,
    steps: [],
  };
  if (!input || !input.transport || typeof input.transport.connect !== 'function') {
    report.error = 'no transport';
    return report;
  }
  try {
    const session = await input.transport.connect({
      host: endpoint.host,
      port: endpoint.port,
      secure: Boolean(endpoint.secure),
      starttls: Boolean(endpoint.starttls),
    });
    const greet = String(await session.read());
    const greetOk = protocol === 'smtp' ? greet.startsWith('220') : greet.startsWith('* OK') || greet.startsWith('*OK');
    report.steps.push({ step: 'greeting', ok: greetOk });
    if (protocol === 'smtp') {
      await session.write('EHLO shadowfax');
      const ehlo = String(await session.read());
      report.steps.push({ step: 'ehlo', ok: ehlo.startsWith('250') });
    }
    if (auth === 'oauth') {
      const tag = protocol === 'imap' ? 'A1 AUTHENTICATE XOAUTH2' : 'AUTH XOAUTH2';
      await session.write(tag + ' ' + secret);
    } else if (protocol === 'imap') {
      await session.write('A1 LOGIN ' + String(input.username || 'user') + ' ' + secret);
    } else {
      await session.write('AUTH PLAIN ' + Buffer.from('\0' + String(input.username || 'user') + '\0' + secret).toString('base64'));
    }
    const authLine = String(await session.read());
    const authOk = protocol === 'smtp' ? authLine.startsWith('235') : /^A1 OK/i.test(authLine);
    report.steps.push({ step: 'auth', ok: authOk });
    if (protocol === 'imap') {
      await session.write('A2 LOGOUT');
      await session.read();
    } else {
      await session.write('QUIT');
      await session.read();
    }
    report.steps.push({ step: 'quit', ok: true });
    report.ok = report.steps.every((step) => step.ok);
    if (typeof session.close === 'function') await session.close();
  } catch (error) {
    report.ok = false;
    report.error = error && error.clean ? 'report leaked a secret' : redact(error && error.message, secret);
    report.steps = report.steps.map((step) => ({ step: step.step, ok: step.ok }));
  }
  assertClean(report, secret);
  return report;
}

function scriptedTransport(lines, options) {
  const sent = [];
  let cursor = 0;
  const failOn = options && options.failOn;
  return {
    sent,
    connect() {
      return {
        async read() {
          const line = lines[cursor] || '';
          cursor++;
          return line;
        },
        async write(line) {
          sent.push(line);
          if (failOn && line.startsWith(failOn)) {
            const error = new Error('server said ' + (options.secretEcho || 'no'));
            throw error;
          }
        },
        async close() {},
      };
    },
  };
}

function liveTransport() {
  const net = require('net');
  const tls = require('tls');
  return {
    connect({ host, port, secure }) {
      return new Promise((resolveSocket, rejectSocket) => {
        const socket = (secure ? tls : net).connect({ host, port, servername: host, timeout: 8000 });
        const pending = [];
        let buf = '';
        let waiter = null;
        const timer = setTimeout(() => {
          socket.destroy();
          rejectSocket(new Error('timed out'));
        }, 8000);
        function take() {
          const nl = buf.indexOf('\n');
          if (nl < 0) return false;
          const line = buf.slice(0, nl).replace(/\r$/, '');
          buf = buf.slice(nl + 1);
          if (waiter) {
            const current = waiter;
            waiter = null;
            current(line);
          } else pending.push(line);
          return true;
        }
        socket.on('data', (chunk) => {
          buf += chunk.toString('utf8');
          while (take()) {}
        });
        socket.once('error', (error) => {
          clearTimeout(timer);
          rejectSocket(error);
        });
        socket.once(secure ? 'secureConnect' : 'connect', () => {
          clearTimeout(timer);
          resolveSocket({
            read() {
              if (pending.length) return Promise.resolve(pending.shift());
              return new Promise((resolveRead, rejectRead) => {
                waiter = resolveRead;
                socket.once('error', rejectRead);
              });
            },
            write(line) {
              socket.write(String(line) + '\r\n');
            },
            close() {
              socket.end();
            },
          });
        });
      });
    },
  };
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.some((arg) => arg === '--secret' || /^secret=/i.test(arg))) {
    console.error(JSON.stringify({ ok: false, error: 'do not pass secrets on the command line' }));
    process.exit(2);
  }
  if (!argv.includes('--live')) {
    console.error(JSON.stringify({ ok: false, error: 'refusing a network check without --live; tests inject a transport' }));
    process.exit(2);
  }
  const secret = process.env.MAIL_SECRET || '';
  if (!secret) {
    console.error(JSON.stringify({ ok: false, error: 'set MAIL_SECRET in the environment' }));
    process.exit(2);
  }
  const file = argv.find((arg) => arg.endsWith('.json'));
  if (!file) {
    console.error(JSON.stringify({ ok: false, error: 'pass a json file with provider and protocol' }));
    process.exit(2);
  }
  let data;
  try {
    data = JSON.parse(require('fs').readFileSync(file, 'utf8'));
  } catch (e) {
    console.error(JSON.stringify({ ok: false, error: 'invalid json' }));
    process.exit(1);
  }
  const resolved = resolve(data.provider, data);
  const protocol = data.protocol === 'smtp' ? 'smtp' : 'imap';
  const endpoint = resolved.ok ? (protocol === 'smtp' ? resolved.smtp : resolved.imap) : null;
  if (!resolved.ok || !endpoint || !endpoint.secure) {
    console.error(JSON.stringify({ ok: false, error: resolved.ok ? 'live check dials implicit TLS only' : resolved.error }));
    process.exit(2);
  }
  const report = await checkConnection({
    provider: data.provider,
    protocol,
    auth: data.auth,
    username: data.username,
    secret,
    transport: liveTransport(),
  });
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exit(1);
}

module.exports = { checkConnection, redact, scriptedTransport, forms };

if (require.main === module) {
  main().catch(() => {
    console.error(JSON.stringify({ ok: false, error: 'check failed' }));
    process.exit(1);
  });
}
