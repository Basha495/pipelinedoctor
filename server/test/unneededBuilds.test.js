import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findUnneededBuilds } from '../src/analysis/unneededBuilds.js';
import { at, makeAttempt } from './analysisHelpers.js';

const find = (attempts) =>
  findUnneededBuilds({ attempts, projectKey: 'vitejs/vite', defaultBranch: 'main' });

// The design's example: the old run is 10:00 to 10:12 and a newer one is created at 10:04.
const oldRun = (changes) => makeAttempt({ runId: 1, ...changes });
const newRun = (changes) => makeAttempt({
  runId: 2, runCreatedAt: at('10:04'), startedAt: at('10:04'), endedAt: at('10:16'), ...changes,
});

test('a run that kept going after a newer commit wasted the time after it', () => {
  assert.deepEqual(find([newRun(), oldRun()]), {
    runs: [{
      runId: 1,
      newerRunId: 2,
      workflowId: 3,
      workflowName: 'CI',
      url: 'https://github.com/vitejs/vite/actions/runs/1',
      wastedMinutes: 8,
    }],
    totalWastedMinutes: 8,
  });
});

test('runs that do not replace each other are not unneeded', () => {
  const cases = {
    'same branch name in two forks': [{ headRepo: 'a/vite' }, { headRepo: 'b/vite' }],
    "the project's own main branch": [{ headBranch: 'main' }, { headBranch: 'main' }],
    'same commit': [{ commitSha: 'same' }, { commitSha: 'same' }],
    'different event': [{ event: 'push' }, { event: 'pull_request' }],
    'different workflow': [{ workflowId: 3 }, { workflowId: 4 }],
    'different branch': [{ headBranch: 'one' }, { headBranch: 'two' }],
    'an event that is not push or pull_request': [{ event: 'schedule' }, { event: 'schedule' }],
    'unknown source (deleted fork)': [{ headRepo: null }, { headRepo: null }],
    // Real case (vitejs/vite): the project already cancels outdated builds. Stopping takes a moment.
    'the old run was cancelled': [{ conclusion: 'cancelled' }, {}],
    'overlap of 30 seconds': [{ endedAt: at('10:04:30') }, {}],
    'old run ended before the newer one': [{ endedAt: at('10:03') }, {}],
    'old run still going': [{ endedAt: null, status: 'in_progress', conclusion: null }, {}],
  };
  for (const [name, [older, newer]] of Object.entries(cases)) {
    assert.deepEqual(find([oldRun(older), newRun(newer)]), { runs: [], totalWastedMinutes: 0 }, name);
  }
});

test("a fork's own main branch still counts", () => {
  const fork = { headRepo: 'someone/vite', headBranch: 'main' };
  assert.equal(find([oldRun(fork), newRun(fork)]).totalWastedMinutes, 8);
});

test('with several newer runs, the earliest one is used', () => {
  const third = newRun({ runId: 3, runCreatedAt: at('10:09'), startedAt: at('10:09'), endedAt: at('10:20') });
  const { runs, totalWastedMinutes } = find([third, newRun(), oldRun()]);
  const byId = runs.toSorted((a, b) => a.runId - b.runId);
  // Run 1 wasted 10:04 to 10:12. Run 2 wasted 10:09 to 10:16.
  assert.deepEqual(byId.map((run) => [run.runId, run.newerRunId, run.wastedMinutes]), [[1, 2, 8], [2, 3, 7]]);
  assert.equal(totalWastedMinutes, 15);
});

test('the newer run may still be going', () => {
  const running = newRun({ status: 'in_progress', conclusion: null, endedAt: null });
  assert.equal(find([oldRun(), running]).totalWastedMinutes, 8);
});

test('a re-run two days later does not add to the wasted time', () => {
  const later = oldRun({
    attempt: 2, startedAt: new Date('2026-12-22T10:00:00Z'), endedAt: new Date('2026-12-22T10:12:00Z'),
  });
  assert.equal(find([later, oldRun(), newRun()]).totalWastedMinutes, 8);
  // Without its first attempt we can't know when the run first ended.
  assert.equal(find([later, newRun()]).totalWastedMinutes, 0);
});
