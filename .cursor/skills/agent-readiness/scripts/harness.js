#!/usr/bin/env node
'use strict';

const fs = require('fs');

const AGENTS = new Set(['claude-code', 'cursor', 'codex', 'gemini-cli', 'other']);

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

function validateHarness(spec) {
  const errors = [];
  if (!spec || typeof spec !== 'object') return { ok: false, errors: ['expected an object'] };
  if (!String(spec.product || '').trim()) errors.push('product');
  if (!String(spec.docsRevision || '').trim()) errors.push('docsRevision');
  const tasks = Array.isArray(spec.tasks) ? spec.tasks : null;
  if (!tasks || !tasks.length) errors.push('tasks');
  const ids = new Set();
  for (const task of tasks || []) {
    if (!task || !task.id) {
      errors.push('task-id');
      continue;
    }
    if (ids.has(task.id)) errors.push('duplicate-task:' + task.id);
    ids.add(task.id);
    if (!AGENTS.has(task.agent)) errors.push('agent:' + task.id);
    if (task.agent === 'other' && !String(task.agentName || '').trim()) errors.push('agent-name:' + task.id);
    if (!String(task.goal || '').trim()) errors.push('goal:' + task.id);
    const inputs = task.allowedInputs || [];
    if (!inputs.includes('docs')) errors.push('docs-only:' + task.id);
    if (!String(task.successCheck || '').trim()) errors.push('success-check:' + task.id);
    if (!Array.isArray(task.mustNot) || !task.mustNot.length) errors.push('must-not:' + task.id);
  }
  return { ok: errors.length === 0, errors: [...new Set(errors)].sort(), tasks: tasks ? tasks.length : 0 };
}

function gradeResults(spec, results) {
  const specCheck = validateHarness(spec);
  if (!specCheck.ok) return { ok: false, errors: specCheck.errors, tasks: [] };
  const rows = Array.isArray(results) ? results : [];
  const byId = new Map();
  for (const row of rows) {
    if (row && row.taskId) byId.set(String(row.taskId), row);
  }
  const tasks = spec.tasks.map((task) => {
    const row = byId.get(String(task.id));
    if (!row) return { taskId: task.id, status: 'missing' };
    if (row.docsRevision && row.docsRevision !== spec.docsRevision) {
      return { taskId: task.id, status: 'stale-result' };
    }
    const passed = row.installed === true && row.taskCompleted === true && !(row.failures || []).length;
    return {
      taskId: task.id,
      status: passed ? 'pass' : 'fail',
      failure: row.failure || (row.failures && row.failures[0]) || null,
      docsFault: Boolean(row.docsFault) || !passed,
    };
  });
  const failed = tasks.filter((task) => task.status !== 'pass');
  return {
    ok: failed.length === 0,
    docsRevision: spec.docsRevision,
    passed: tasks.length - failed.length,
    failed: failed.length,
    tasks,
  };
}

function main() {
  let data;
  try {
    data = JSON.parse(readInput(process.argv[2]));
  } catch (e) {
    console.error(JSON.stringify({ ok: false, error: 'invalid json' }));
    process.exit(1);
  }
  const command = process.argv[3] || 'validate';
  const result = command === 'grade' ? gradeResults(data.spec || data, data.results || []) : validateHarness(data);
  const text = JSON.stringify(result, null, 2);
  if (!result.ok) {
    console.error(text);
    process.exit(1);
  }
  console.log(text);
}

module.exports = { validateHarness, gradeResults, AGENTS };

if (require.main === module) main();
