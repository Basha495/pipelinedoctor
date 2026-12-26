import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateScore } from '../src/analysis/score.js';

const score = (changes) =>
  calculateScore({ finishedRuns: 100, flakyShare: 0, unneededPercent: 0, setupShare: 0, ...changes });

test("the design's example is 41, Unhealthy", () => {
  assert.deepEqual(score({ flakyShare: 0.15, unneededPercent: 4, setupShare: 4 / 12 }), {
    score: 41,
    grade: 'Unhealthy',
    penalties: { flaky: 30, unneeded: 4, setup: 25 },
  });
});

test('no problems is 100, and each penalty has a limit', () => {
  assert.equal(score().score, 100);
  const worst = score({ flakyShare: 1, unneededPercent: 100, setupShare: 1 });
  assert.deepEqual(worst.penalties, { flaky: 40, unneeded: 30, setup: 30 });
  assert.equal(worst.score, 0);
});

test('the grade changes at 80 and 60', () => {
  const graded = (flaky, unneededPercent) => {
    const result = score({ flakyShare: flaky / 200, unneededPercent });
    return [result.score, result.grade];
  };
  assert.deepEqual(graded(20, 0), [80, 'Healthy']);
  assert.deepEqual(graded(21, 0), [79, 'Needs attention']);
  assert.deepEqual(graded(40, 0), [60, 'Needs attention']);
  assert.deepEqual(graded(40, 1), [59, 'Unhealthy']);
});

test('the shown penalties always add up to the score', () => {
  const { score: total, penalties } = score({ flakyShare: 0.022, unneededPercent: 4.4, setupShare: 0.0587 });
  assert.equal(100 - penalties.flaky - penalties.unneeded - penalties.setup, total);
  assert.ok(Object.values(penalties).every(Number.isInteger));
});

test('needs 10 finished runs', () => {
  assert.equal(score({ finishedRuns: 9 }).score, null);
  assert.equal(score({ finishedRuns: 9 }).grade, null);
  assert.equal(score({ finishedRuns: 10 }).score, 100);
});
