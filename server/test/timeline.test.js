import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildTimeline } from '../src/analysis/timeline.js';
import { at, makeAttempt } from './analysisHelpers.js';

const none = { flakyRuns: [], unneededRuns: [] };
const resultsOf = (attempts, problems = none) => buildTimeline({ attempts, ...problems }).map((item) => item.result);

test('has one item for each attempt, oldest first, with a link to that attempt', () => {
  const items = buildTimeline({
    attempts: [makeAttempt({ runId: 2, startedAt: at('11:00'), endedAt: at('11:05') }), makeAttempt()],
    ...none,
  });
  assert.deepEqual(items.map((item) => item.runId), [1, 2]);
  assert.deepEqual(items[0], {
    runId: 1, attempt: 1, workflowId: 3, workflowName: 'CI', startedAt: at('10:00'), minutes: 12, result: 'passed',
    url: 'https://github.com/vitejs/vite/actions/runs/1/attempts/1',
  });
});

test('says how each attempt ended', () => {
  const endings = ['success', 'failure', 'timed_out', 'cancelled'];
  const attempts = endings.map((conclusion, i) => makeAttempt({ runId: i + 1, conclusion }));
  assert.deepEqual(resultsOf(attempts), ['passed', 'failed', 'failed', 'cancelled']);
});

test('marks only the failed attempts of a flaky run, and outdated runs', () => {
  const attempts = [
    makeAttempt({ conclusion: 'failure' }),
    makeAttempt({ attempt: 2, startedAt: at('11:00'), endedAt: at('11:12') }),
    makeAttempt({ runId: 2, startedAt: at('12:00'), endedAt: at('12:12') }),
  ];
  const problems = { flakyRuns: [{ runId: 1, failedAttempts: [1] }], unneededRuns: [{ runId: 2 }] };
  assert.deepEqual(resultsOf(attempts, problems), ['flaky', 'passed', 'outdated']);
});
