---
name: agent-readiness
description: Checks whether a coding agent can install and use a developer product from the docs alone, and flags deprecated calls and wrong package versions in those docs. Use when the founder wants Claude Code, Cursor, or another coding agent to succeed from the docs. Does not run the agent or publish docs.
license: MIT
disable-model-invocation: true
---

# Agent readiness

Coding agents copy the first snippet that looks finished. A deprecated call in the docs becomes the call they write. A version pin from last year becomes the install. The test is a real task, run from the docs, not a reading of the generated code.

Two checks. The docs scan is local. The install test is a record the founder fills in after a person runs the agent. This skill does not launch the agent.

## Process

From repo root:

```bash
node scripts/run-state-check.js agent-readiness
node skills/agent-readiness/scripts/stale-docs.js docs.json
node skills/agent-readiness/scripts/harness.js harness.json
node skills/agent-readiness/scripts/harness.js result.json grade
```

`docs.json`:

```json
{
  "manifest": {
    "package": "northstar",
    "version": "3.2.1",
    "deprecated": [{ "symbol": "createInvoice", "replacement": "invoices.create", "since": "3.0.0" }]
  },
  "manifestPath": "package.json",
  "docs": [{ "path": "docs/send.md", "text": "..." }]
}
```

The scan reads fenced blocks and inline code, not the prose that says "do not call" a symbol. A pin other than `manifest.version` is a finding. The manifest file itself is skipped when `manifestPath` matches. Fix the docs, then scan again. Do not patch the product to match a stale example.

`harness.json` is the task list a person will run:

```json
{
  "product": "Northstar",
  "docsRevision": "2026-11-01",
  "tasks": [
    {
      "id": "install-send",
      "agent": "cursor",
      "goal": "Install the SDK using only the docs and send a test invoice.",
      "allowedInputs": ["docs"],
      "successCheck": "The command exits 0 and prints an invoice id.",
      "mustNot": ["guess an endpoint that is not in the docs"]
    }
  ]
}
```

`agent` is `claude-code`, `cursor`, `codex`, `gemini-cli`, or `other` with an `agentName`. `allowedInputs` must include `docs`. `successCheck` is an observable result, not "the code looks right." `mustNot` is the shortcut that would make a fake pass.

Auth and setup have to be sentences an agent can follow: the environment variable name, the header, the success body, the error body, and what to do on a rate limit. Screenshots do not count. A secret does not go in the harness file.

`grade` reads `{ "spec", "results" }`. A result is `{ "taskId", "installed", "taskCompleted", "docsRevision", "failure", "docsFault" }`. Missing, stale revision, or not both installed and completed is a fail. The fix is the docs, then the same task id, then grade again. Repeat after every major release, and bump `docsRevision` when the docs change.

Whether agents recommend the product in prose answers is an `aeo` reading, not this grade. Do not open `aeo` unless they asked.

`llms.txt` and a markdown twin of a docs page help agents that fetch them. Google Search does not use `llms.txt` for ranking. Keep the file pointed at the current docs, not at a second copy that drifts.

## Output

- Stale symbols and version pins, with path and replacement
- Harness errors, or a task list a person can run
- Grade: pass count, fail count, the failure sentence
- The docs change to make, and the task id to rerun

## Done

Doc findings came from the files they passed. The grade came from a result record, not from reading a generated snippet and trusting it. No agent was launched from here.

## Refuse

A generated install script offered as proof the install works. A pass with no success check. Editing the product's repo. Putting a token, a key, or a customer payload in the harness.
