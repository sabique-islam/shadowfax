# Mailbox safety

The resolver is the host list. Read the account's own server screen when it disagrees, and pass those labels. Zoho personal and Zoho organization are different hosts. Fastmail's basic plans may not include IMAP, and the password is an app password, not the account password. iCloud wants an app-specific password. The IMAP username is often the name part; the SMTP username is the full address. Yahoo wants an app password. Gmail IMAP has to be enabled on the account. Consumer Outlook IMAP has to be enabled, and the auth method is OAuth.

Scopes to request, by job:

- Read: Gmail `gmail.readonly`. Graph `Mail.Read`.
- Draft: the Gmail compose scope. Graph `Mail.ReadWrite`.
- Send: Gmail `gmail.send`. Graph `Mail.Send`. Add Graph `offline_access` only if they need a refresh token.
- IMAP on Microsoft, if they insist: `IMAP.AccessAsUser.All` and `SMTP.Send`.

Do not request Gmail `gmail.modify`, the full Gmail mailbox scope, or a Microsoft application permission that reads every mailbox in the tenant. Delegated access, one user, is the whole grant.

The Gmail compose scope includes sending. The scope will not save you. `plan` plus an approval that names the draft id is the gate.

Tokens:

- Environment or the OS keychain. Not the repo, not run-state, not a chat paste copied into a file.
- File mode restricted to the user if a file is unavoidable.
- Access tokens expire. Keep the refresh token. Delete both on disconnect.
- Never log a header, a command, or an error that still contains the secret. The checker redacts the secret and its base64 form from the report. The bytes on the wire still have to authenticate.

Caps, confirm on the account, they move:

- Gmail personal: 500 messages in a rolling day. Workspace paid: 2000. Workspace trial: 500. SMTP clients: 100 recipients on a message.
- Microsoft 365: a recipient budget and a per-minute rate, plus a tenant external cap. The resolver does not pretend there is a single message-count ceiling. Pass the number the admin confirmed.

A 429 or a "try again" is a stop, not a retry loop. One live `--live` check is a diagnosis. It is not a poll.
