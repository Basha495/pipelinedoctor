import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildReport } from '../src/analysis/report.js';
import { at, makeAttempt, makeJob } from './analysisHelpers.js';

const project = { key: 'vitejs/vite', defaultBranch: 'main' };
const report = (changes) =>
  buildReport({ attempts: [], jobs: [], failedJobs: [], project, uncheckedRunIds: [], ...changes });

// Healthy runs on separate branches, so none of them replaces another.
const healthyRuns = (count, firstId = 100) =>
  Array.from({ length: count }, (_, i) => makeAttempt({ runId: firstId + i, headBranch: `branch-${i}` }));

test('no runs at all gives no_actions', () => {
  const result = report();
  assert.equal(result.outcome, 'no_actions');
  assert.equal(result.score, null);
  assert.deepEqual(result.coverage, { from: null, to: null, finishedRuns: 0, uncheckedRuns: 0, sampledRuns: 0 });
});

test('ten healthy runs score 100, nine are not enough data', () => {
  const ten = report({ attempts: healthyRuns(10) });
  assert.deepEqual([ten.outcome, ten.score, ten.grade], ['scored', 100, 'Healthy']);
  const nine = report({ attempts: healthyRuns(9) });
  assert.deepEqual([nine.outcome, nine.score, nine.grade], ['not_enough_data', null, null]);
});

test('too little data still shows what was found', () => {
  const attempts = [
    makeAttempt({ conclusion: 'failure' }),
    makeAttempt({ attempt: 2, startedAt: at('11:00'), endedAt: at('11:12') }),
  ];
  const result = report({ attempts });
  assert.equal(result.outcome, 'not_enough_data');
  assert.equal(result.minutesWasted, 12);
  assert.equal(result.fixes.length, 1);
});

test('ignores bot events, skipped runs and impossible durations', () => {
  const result = report({
    attempts: [
      ...healthyRuns(10),
      makeAttempt({ runId: 1, event: 'issue_comment', conclusion: 'failure' }),
      makeAttempt({ runId: 1, attempt: 2, event: 'issue_comment' }),
      makeAttempt({ runId: 2, conclusion: 'skipped' }),
      makeAttempt({ runId: 3, durationMinutes: 500 }),
    ],
  });
  assert.equal(result.coverage.finishedRuns, 10);
  assert.equal(result.score, 100);
});

test('a skipped run does not make an older one unneeded', () => {
  const skipped = makeAttempt({ runId: 2, runCreatedAt: at('10:04'), conclusion: 'skipped' });
  assert.deepEqual(report({ attempts: [makeAttempt(), skipped] }).unneeded, { runs: [], totalWastedMinutes: 0 });
});

test('a run that is flaky and unneeded counts only as flaky', () => {
  const result = report({
    attempts: [
      makeAttempt({ conclusion: 'failure' }),
      makeAttempt({ attempt: 2, startedAt: at('11:00'), endedAt: at('11:12') }),
      makeAttempt({ runId: 2, runCreatedAt: at('10:04'), startedAt: at('10:04'), endedAt: at('10:16') }),
    ],
  });
  assert.equal(result.flaky.runs.length, 1);
  assert.deepEqual(result.unneeded, { runs: [], totalWastedMinutes: 0 });
  assert.equal(result.minutesWasted, 12);
});

test('the score uses shares of the counted runs and minutes', () => {
  // 10 runs of 12 minutes. One replaced run wasted 6 of the 120 minutes: 5%.
  const attempts = [
    ...healthyRuns(8),
    makeAttempt({ runId: 1 }),
    makeAttempt({ runId: 2, runCreatedAt: at('10:06'), startedAt: at('10:06'), endedAt: at('10:18') }),
  ];
  const result = report({ attempts });
  assert.deepEqual(result.penalties, { flaky: 0, unneeded: 5, setup: 0 });
  assert.equal(result.score, 95);
});

test('unchecked runs leave the flaky share and are counted in the coverage', () => {
  const attempts = [
    ...healthyRuns(20),
    makeAttempt({ runId: 1, conclusion: 'failure' }),
    makeAttempt({ runId: 1, attempt: 2 }),
    makeAttempt({ runId: 2, attempt: 3 }), // its earlier attempts were not fetched
  ];
  const result = report({ attempts, uncheckedRunIds: [2] });
  assert.equal(result.coverage.finishedRuns, 22);
  assert.equal(result.coverage.uncheckedRuns, 1);
  // 1 of 21 checked runs x 200 = 9.5, so 10. With all 22 runs it would be 9.
  assert.equal(result.penalties.flaky, 10);
});

test('coverage shows the dates and how many runs were sampled', () => {
  const early = makeAttempt({ runId: 1, runCreatedAt: at('08:00') });
  const late = makeAttempt({ runId: 2, runCreatedAt: at('09:30'), headBranch: 'other' });
  const { coverage } = report({ attempts: [late, early], jobs: [makeJob({ runId: 1 }), makeJob({ runId: 1, name: 'lint' })] });
  assert.deepEqual(coverage, { from: at('08:00'), to: at('09:30'), finishedRuns: 2, uncheckedRuns: 0, sampledRuns: 1 });
});

test('slow setup could be saved, but is not counted as wasted', () => {
  const result = report({
    attempts: healthyRuns(10),
    jobs: [makeJob({ runId: 100, seconds: 600, steps: [{ name: 'npm ci', seconds: 120 }] })],
  });
  assert.equal(result.minutesWasted, 0);
  assert.equal(result.minutesCouldSave, 10); // half of 2 minutes, for 10 runs
  assert.equal(result.penalties.setup, 15); // 120 of 600 seconds x 75
  assert.equal(result.setup.flagged.length, 1);
  assert.equal(result.setup.slowestSteps.length, 1);
});

test('the flaky fix names the failed job and links to the real run', () => {
  const attempts = [
    ...healthyRuns(10),
    makeAttempt({ conclusion: 'failure' }),
    makeAttempt({ attempt: 2, startedAt: at('11:00'), endedAt: at('11:12') }),
  ];
  const failedJobs = [makeJob({ name: 'test (windows)', conclusion: 'failure' })];
  const result = report({ attempts, failedJobs });
  assert.match(result.fixes[0].title, /test \(windows\)/);
  assert.equal(result.fixes[0].evidence[0].url, 'https://github.com/vitejs/vite/actions/runs/1/attempts/1');
  assert.equal(result.flaky.failedJobs[0].jobName, 'test (windows)');
});
