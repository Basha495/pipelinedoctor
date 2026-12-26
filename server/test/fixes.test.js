import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countFailedJobs, rankFixes } from '../src/analysis/fixes.js';
import { makeAttempt, makeJob } from './analysisHelpers.js';

const url = (runId) => `https://github.com/vitejs/vite/actions/runs/${runId}`;
const none = {
  flaky: { runs: [], failedJobs: [] },
  unneeded: { runs: [] },
  setup: { flagged: [], savings: [] },
};
const flakyRun = (runId, wastedMinutes) => ({ runId, commitSha: 'c', failedAttempts: [1], wastedMinutes });

test('counts which jobs failed, most often first', () => {
  const failed = (runId, name, changes) => makeJob({ runId, name, conclusion: 'failure', ...changes });
  const counted = countFailedJobs({
    flakyRuns: [flakyRun(1, 5), flakyRun(2, 5)],
    failedJobs: [
      failed(1, 'lint'),
      failed(1, 'test'),
      failed(2, 'test', { conclusion: 'timed_out' }),
      failed(2, 'build', { conclusion: 'success' }), // did not fail
      failed(3, 'lint'), // not a flaky run
      failed(1, 'lint', { attempt: 2 }), // not one of the wasted attempts
    ],
  });
  assert.deepEqual(counted, [
    { workflowId: 3, workflowName: 'CI', jobName: 'test', count: 2, url: `${url(1)}/job/9` },
    { workflowId: 3, workflowName: 'CI', jobName: 'lint', count: 1, url: `${url(1)}/job/9` },
  ]);
});

// Many projects end with a job that only says whether all the others passed.
test('a job that started after another one had failed is not blamed', () => {
  const at = (minute) => new Date(Date.UTC(2026, 11, 20, 10, minute));
  const failed = (runId, name, start, end) =>
    makeJob({ runId, name, conclusion: 'failure', startedAt: at(start), endedAt: at(end) });
  const counted = countFailedJobs({
    flakyRuns: [flakyRun(1, 43), flakyRun(2, 50)],
    failedJobs: [
      failed(1, 'all checks passed', 40, 41),
      failed(1, 'test', 0, 30),
      failed(1, 'lint', 5, 35), // side by side with "test", so it failed by itself
      failed(2, 'docs', 45, 50), // later, but in another run
    ],
  });
  assert.deepEqual(counted.map((job) => job.jobName), ['test', 'lint', 'docs']);
});

test('makes one fix per problem and workflow, ranked by minutes, with links to the runs', () => {
  const fixes = rankFixes({
    flaky: { runs: [flakyRun(1, 5), flakyRun(2, 7), flakyRun(3, 1)], failedJobs: [] },
    unneeded: { runs: [{ runId: 4, newerRunId: 5, workflowId: 3, workflowName: 'CI', url: url(4), wastedMinutes: 30 }] },
    setup: {
      flagged: [{
        workflowId: 3, workflowName: 'CI', jobName: 'test', stepName: 'npm ci',
        medianSeconds: 120, shareOfJob: 0.4, runId: 5, exampleSeconds: 150, url: `${url(5)}/job/9`,
      }],
      savings: [{ workflowId: 3, workflowName: 'CI', secondsPerRun: 60 }],
    },
    attempts: [
      makeAttempt({ runId: 1 }), makeAttempt({ runId: 1, attempt: 2 }), makeAttempt({ runId: 2 }),
      makeAttempt({ runId: 3, workflowId: 5, workflowName: 'Docs' }), makeAttempt({ runId: 4 }),
    ],
  });
  assert.deepEqual(fixes.map((fix) => [fix.type, fix.workflowName, fix.minutesSaved]), [
    ['unneeded', 'CI', 30],
    ['flaky', 'CI', 12],
    ['setup', 'CI', 3], // 60 seconds for each of the 3 CI runs, not for each attempt
    ['flaky', 'Docs', 1],
  ]);
  assert.deepEqual(fixes[1].evidence, [
    { runId: 2, url: `${url(2)}/attempts/1`, minutes: 7 },
    { runId: 1, url: `${url(1)}/attempts/1`, minutes: 5 },
  ]);
  // The time of the linked run itself, not the median, so the link shows the same number.
  assert.deepEqual(fixes[2].evidence, [{ runId: 5, url: `${url(5)}/job/9`, minutes: 2.5 }]);
  for (const fix of fixes) {
    assert.ok(fix.title && fix.advice);
    assert.doesNotMatch(`${fix.title} ${fix.advice}`, /certain|definitely/i);
  }
});

// The address of a run opens its newest attempt. That one passed, so it would look like a wrong finding.
test('the link for a random failure opens the first attempt that failed', () => {
  const [fix] = rankFixes({
    ...none,
    flaky: { runs: [{ ...flakyRun(1, 5), failedAttempts: [2, 3] }], failedJobs: [] },
    attempts: [makeAttempt({ runId: 1 })],
  });
  assert.equal(fix.evidence[0].url, `${url(1)}/attempts/2`);
});

test('the flaky fix names the job that failed most, or only the workflow', () => {
  const titleWith = (failedJobs) => rankFixes({
    ...none,
    flaky: { runs: [flakyRun(1, 5)], failedJobs },
    attempts: [makeAttempt({ runId: 1 })],
  })[0].title;
  const named = titleWith([
    { workflowId: 5, workflowName: 'Docs', jobName: 'deploy', count: 9, url: '' },
    { workflowId: 3, workflowName: 'CI', jobName: 'test (ubuntu)', count: 2, url: '' },
  ]);
  assert.match(named, /test \(ubuntu\)/);
  assert.match(named, /CI/);
  assert.doesNotMatch(named, /deploy/);
  assert.match(titleWith([]), /CI/);
});

// Not every setup step downloads packages. "Setup EKS cluster" starts a whole cluster.
test('the advice for a slow setup step is right for any kind of setup', () => {
  const [fix] = rankFixes({
    ...none,
    setup: {
      flagged: [{ workflowId: 3, stepName: 'Setup EKS cluster', runId: 1, exampleSeconds: 733, url: url(1) }],
      savings: [{ workflowId: 3, workflowName: 'CI', secondsPerRun: 60 }],
    },
    attempts: [makeAttempt({ runId: 1 })],
  });
  assert.equal(fix.title, 'Speed up the "Setup EKS cluster" step in CI');
  assert.match(fix.advice, /likely only prepares the job/); // we know it only by its name
  assert.match(fix.advice, /If it downloads or builds the same things every time, cache them/);
  assert.match(fix.advice, /assumes that caching saves half/);
});

test('a fix that covers several setup steps says so, because the saving is for all of them', () => {
  const titleFor = (stepNames) => rankFixes({
    ...none,
    setup: {
      flagged: stepNames.map((stepName) => ({ workflowId: 3, stepName, runId: 1, exampleSeconds: 90, url: url(1) })),
      savings: [{ workflowId: 3, workflowName: 'CI', secondsPerRun: 95 }],
    },
    attempts: [makeAttempt({ runId: 1 })],
  })[0].title;
  assert.equal(titleFor(['npm ci', 'Setup Java']), 'Speed up 2 setup steps in CI, starting with "npm ci"');
  assert.equal(titleFor(['npm ci', 'npm ci']), 'Speed up the "npm ci" step in CI'); // one step, in two jobs
});

test('setup evidence links each build only once when several slow steps share it', () => {
  const [fix] = rankFixes({
    ...none,
    setup: {
      flagged: [
        { workflowId: 3, stepName: 'npm ci', runId: 1, exampleSeconds: 150, url: `${url(1)}/job/9` },
        { workflowId: 3, stepName: 'Setup Node', runId: 1, exampleSeconds: 120, url: `${url(1)}/job/10` },
        { workflowId: 3, stepName: 'npm ci', runId: 2, exampleSeconds: 90, url: `${url(2)}/job/11` },
      ],
      savings: [{ workflowId: 3, workflowName: 'CI', secondsPerRun: 210 }],
    },
    attempts: [makeAttempt({ runId: 1 }), makeAttempt({ runId: 2 })],
  });

  assert.deepEqual(fix.evidence, [
    { runId: 1, url: `${url(1)}/job/9`, minutes: 2.5 },
    { runId: 2, url: `${url(2)}/job/11`, minutes: 1.5 },
  ]);
});

test('two workflows with the same name get their own fixes', () => {
  const unneededRun = (runId, workflowId) =>
    ({ runId, newerRunId: 9, workflowId, workflowName: 'CI', url: url(runId), wastedMinutes: 5 });
  const slowStep = (workflowId, stepName) => ({
    workflowId, workflowName: 'CI', jobName: 'test', stepName, medianSeconds: 60, shareOfJob: 0.5, runId: 1, exampleSeconds: 60, url: url(1),
  });
  const fixes = rankFixes({
    flaky: { runs: [flakyRun(1, 5), flakyRun(2, 5)], failedJobs: [] },
    unneeded: { runs: [unneededRun(3, 3), unneededRun(4, 4)] },
    setup: {
      flagged: [slowStep(3, 'npm ci'), slowStep(4, 'Setup Node')],
      savings: [3, 4].map((workflowId) => ({ workflowId, workflowName: 'CI', secondsPerRun: 60 })),
    },
    attempts: [makeAttempt({ runId: 1, workflowId: 3 }), makeAttempt({ runId: 2, workflowId: 4 })],
  });
  const ofType = (type) => fixes.filter((fix) => fix.type === type);
  assert.deepEqual(ofType('flaky').map((fix) => fix.minutesSaved), [5, 5]);
  assert.deepEqual(ofType('unneeded').map((fix) => fix.minutesSaved), [5, 5]);
  assert.deepEqual(ofType('setup').map((fix) => fix.minutesSaved), [1, 1]);
  assert.match(ofType('setup')[1].title, /Setup Node/);

  const failed = (runId, workflowId) => makeJob({ runId, workflowId, conclusion: 'failure' });
  const counted = countFailedJobs({
    flakyRuns: [flakyRun(1, 5), flakyRun(2, 5)],
    failedJobs: [failed(1, 3), failed(2, 4)],
  });
  assert.deepEqual(counted.map((job) => [job.workflowId, job.count]), [[3, 1], [4, 1]]);
});

test('no problems means no fixes', () => {
  assert.deepEqual(rankFixes({ ...none, attempts: [makeAttempt()] }), []);
});
