import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildReport } from '../src/analysis/report.js';
import { summarizeWorkflows } from '../src/analysis/workflowStats.js';
import { makeAttempt } from './analysisHelpers.js';

const run = (runId, changes) => makeAttempt({ runId, workflowId: 1, workflowName: 'CI', ...changes });

test('counts runs, success rate and times of one workflow', () => {
  const stats = summarizeWorkflows([
    run(1, { durationMinutes: 10 }),
    run(2, { durationMinutes: 20 }),
    run(3, { durationMinutes: 60 }),
    run(4, { durationMinutes: 5, conclusion: 'failure' }),
  ]);
  assert.deepEqual(stats, [{
    workflowId: 1, workflowName: 'CI', runs: 4, successRate: 0.75, medianMinutes: 20, longestMinutes: 60, totalMinutes: 95,
  }]);
});

test('a re-run counts as one run with its newest result, but all of its minutes', () => {
  const [stats] = summarizeWorkflows([
    run(1, { attempt: 2, durationMinutes: 12 }),
    run(1, { attempt: 1, durationMinutes: 8, conclusion: 'failure' }),
  ]);
  assert.equal(stats.runs, 1);
  assert.equal(stats.successRate, 1);
  assert.equal(stats.totalMinutes, 20);
});

test('cancelled runs neither passed nor failed', () => {
  const [mixed] = summarizeWorkflows([run(1), run(2, { conclusion: 'cancelled' })]);
  assert.equal(mixed.successRate, 1);
  const [cancelled] = summarizeWorkflows([run(1, { conclusion: 'cancelled' })]);
  assert.equal(cancelled.successRate, null);
  assert.equal(cancelled.medianMinutes, null);
  assert.equal(cancelled.longestMinutes, null);
});

test('workflows with the same name stay apart, and the most expensive comes first', () => {
  const stats = summarizeWorkflows([
    run(1, { workflowId: 1, durationMinutes: 5 }),
    run(2, { workflowId: 2, durationMinutes: 50 }),
  ]);
  assert.deepEqual(stats.map((item) => item.workflowId), [2, 1]);
});

test('no builds gives an empty list', () => {
  assert.deepEqual(summarizeWorkflows([]), []);
});

test('the report has the workflows, without unfinished runs', () => {
  const report = buildReport({
    attempts: [run(1), run(2, { conclusion: 'skipped' })],
    jobs: [], failedJobs: [], project: { key: 'vitejs/vite', defaultBranch: 'main' }, uncheckedRunIds: [],
  });
  assert.equal(report.workflows.length, 1);
  assert.equal(report.workflows[0].runs, 1);
});
