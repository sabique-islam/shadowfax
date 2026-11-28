---
name: mailbox
description: Resolves mailbox settings for Gmail, Outlook, Zoho, Fastmail, iCloud, Yahoo, and a generic IMAP provider, and checks a connection without printing secrets. Use when the founder wants to read, search, or draft their own mail from the agent. Sends only after an explicit approval of that draft.
license: MIT
disable-model-invocation: true
---

# Mailbox

Read and draft by default. Send one approved draft, or do not send. This is the founder's own mailbox. It is not a cold-email cannon. Prospect notes still go through `outreach`. A reply they already received still goes through `reply-triage`. Do not open those unless the founder asked for the words.

Settings and the refusal rules: [references/safety.md](references/safety.md). The script is the source of host names. Do not type a server name from memory.

## Process

From repo root:

```bash
node scripts/run-state-check.js mailbox
node skills/mailbox/scripts/providers.js resolve.json
node skills/mailbox/scripts/providers.js plan.json plan
node skills/mailbox/scripts/check-connection.js
```

`resolve.json` is `{ "provider": "gmail", "accountKind": "personal" }`. Provider ids: `gmail`, `outlook`, `zoho`, `fastmail`, `icloud`, `yahoo`, `generic`. Aliases cover the obvious vendor names. Generic needs `imapLabels` and `smtpLabels` as separate labels, not a pasted server string in this file if you can avoid it. Zoho needs `profile`: `personal` or `organization`. If the account screen shows a different host, pass `imapLabels` and `smtpLabels` from that screen.

The resolver prints ports, TLS mode, auth choices, scopes to request, scopes to avoid, and the Gmail message cap for the account kind. Outlook's message-count cap is null on purpose. Pass the remaining recipient budget the admin confirmed into `plan`. Do not invent one.

`plan.json` is `{ "cap": 500, "alreadySent": 10, "approvedIds": ["d1"], "requestedIds": ["d1", "d2"] }`. A draft not in `approvedIds` is `not-approved`. Over the cap is `over-cap`. Approval is an explicit yes in the current user message that names the draft id and the recipient. A earlier "you can send mail" is not approval. A scheduled run is not approval.

The connection check speaks greeting, authentication, and quit. Tests inject a transport. A live dial is `node skills/mailbox/scripts/check-connection.js --live account.json` with `MAIL_SECRET` set in the environment, never on the command line. `--live` dials implicit TLS only. A STARTTLS-only port is refused. The JSON it prints has no secret in it. If a report ever contains the secret, stop and treat that as a bug.

OAuth is the default for Gmail and Outlook. App passwords are the fallback where the vendor still issues them (Fastmail, iCloud, Yahoo, Zoho when two-factor is on, Gmail when the account allows it). Microsoft 365 tenants often have basic auth disabled. Do not plan on an app password there. Prefer the Gmail API or Microsoft Graph with the short scopes the resolver lists. IMAP for Gmail needs a broader mailbox grant; do not request that grant when the API scopes are enough. The Gmail compose scope can send, so a compose token is not a safety boundary. The agent is.

Store refresh tokens outside the repo, mode restricted to the user, and delete them when they disconnect. Do not write tokens into run-state, evidence, logs, or chat. Do not echo headers.

Rate: serialize, back off when the server says to wait, and stop at the cap. Gmail's published ceilings are in the resolver and change. Confirm them on the account.

Search and read only the mailbox the user named and the query they named. Draft in the drafts folder. Do not auto-reply. Do not delete.

## Output

- Provider id, auth to use, scopes to request, scopes to avoid
- The plan: allowed draft ids, blocked ids, remaining cap
- Connection steps that passed or the step that failed, with secrets removed
- The one draft waiting, if they asked for words

## Done

Hosts came from the resolver. The report contains no secret. Nothing was sent that was not approved in this conversation by draft id. No token was written into the project.

## Refuse

A secret on the command line or in a file in the repo. Sending a batch the plan blocked. Sending because the token is allowed to send. Reading a mailbox the user did not name. Connecting a tenant-wide application permission that can read every mailbox. Using this skill to spray cold email.
