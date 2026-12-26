import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findFlakyRuns } from '../src/analysis/flakyService.js';

// Builds the attempts of one run. Each result is [conclusion, minutes]; attempt numbers start at 1.
function makeRun(runId, ...results) {
  return results.map(([conclusion, durationMinutes], index) => ({
    runId,
    attempt: index + 1,
    commitSha: `commit-${runId}`,
    conclusion,
    durationMinutes,
  }));
}

const nothingFlaky = { runs: [], totalWastedMinutes: 0 };

test('fail then success is flaky, and the failed attempt is wasted time', () => {
  assert.deepEqual(findFlakyRuns(makeRun(1, ['failure', 12], ['success', 10])), {
    runs: [{ runId: 1, commitSha: 'commit-1', failedAttempts: [1], wastedMinutes: 12 }],
    totalWastedMinutes: 12,
  });
});

test('two failures before a success are both wasted', () => {
  const { runs, totalWastedMinutes } = findFlakyRuns(
    makeRun(1, ['failure', 12], ['failure', 10], ['success', 11]),
  );
  assert.deepEqual(runs[0].failedAttempts, [1, 2]);
  assert.equal(runs[0].wastedMinutes, 22);
  assert.equal(totalWastedMinutes, 22);
});

test('a failure after the last success is not counted', () => {
  const { runs } = findFlakyRuns(makeRun(1, ['failure', 12], ['success', 10], ['failure', 5]));
  assert.deepEqual(runs[0].failedAttempts, [1]);
  assert.equal(runs[0].wastedMinutes, 12);
});

test('fail then cancelled is not flaky', () => {
  assert.deepEqual(findFlakyRuns(makeRun(1, ['failure', 12], ['cancelled', 3])), nothingFlaky);
});

test('success only is not flaky', () => {
  assert.deepEqual(findFlakyRuns(makeRun(1, ['success', 10])), nothingFlaky);
});

test('timed_out counts as a failure', () => {
  const { runs } = findFlakyRuns(makeRun(1, ['timed_out', 60], ['success', 10]));
  assert.deepEqual(runs[0].failedAttempts, [1]);
  assert.equal(runs[0].wastedMinutes, 60);
});

test('attempts can arrive in any order', () => {
  const [first, second, third] = makeRun(1, ['failure', 12], ['failure', 10], ['success', 11]);
  const { runs } = findFlakyRuns([third, second, first]);
  assert.deepEqual(runs[0].failedAttempts, [1, 2]);
  assert.equal(runs[0].wastedMinutes, 22);
});

test('attempts of different runs are kept apart', () => {
  const [a1, a2] = makeRun(1, ['failure', 12], ['success', 10]);
  const [b1, b2] = makeRun(2, ['failure', 7], ['success', 6]);
  const [c1] = makeRun(3, ['failure', 30]); // never succeeded, so it is not flaky
  const { runs, totalWastedMinutes } = findFlakyRuns([a1, b1, c1, b2, a2]);
  const byId = runs.toSorted((x, y) => x.runId - y.runId);
  assert.deepEqual(byId.map((run) => [run.runId, run.wastedMinutes]), [[1, 12], [2, 7]]);
  assert.equal(totalWastedMinutes, 19);
});

test('an empty list gives an empty result', () => {
  assert.deepEqual(findFlakyRuns([]), nothingFlaky);
});

test('the input is not changed', () => {
  const attempts = makeRun(1, ['failure', 12], ['success', 10]).reverse();
  const before = structuredClone(attempts);
  findFlakyRuns(attempts);
  assert.deepEqual(attempts, before);
});
