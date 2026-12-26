import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findSlowSetup } from '../src/analysis/slowSetup.js';
import { makeJob } from './analysisHelpers.js';

const install = (seconds) => ({ name: 'npm ci', seconds });
const installJobs = (...times) =>
  times.map((seconds, i) => makeJob({ runId: i + 1, steps: [install(seconds)] }));
const flaggedNames = (jobs) => findSlowSetup(jobs).flagged.map((step) => step.stepName);

test('flags a setup step of 60 seconds that is 20% of its job', () => {
  const { flagged } = findSlowSetup([makeJob({ seconds: 300, steps: [install(60)] })]);
  assert.deepEqual(flagged, [{
    workflowId: 3,
    workflowName: 'CI',
    jobName: 'test',
    stepName: 'npm ci',
    medianSeconds: 60,
    shareOfJob: 0.2,
    runId: 1,
    exampleSeconds: 60,
    url: 'https://github.com/vitejs/vite/actions/runs/1/job/9',
  }]);
});

test('does not flag 59 seconds, or less than 20% of the job, or other steps', () => {
  assert.deepEqual(flaggedNames([makeJob({ seconds: 100, steps: [install(59)] })]), []);
  assert.deepEqual(flaggedNames([makeJob({ seconds: 301, steps: [install(60)] })]), []);
  assert.deepEqual(flaggedNames([makeJob({ steps: [{ name: 'Run npm test', seconds: 200 }] })]), []);
});

test('uses the median, so one unusual run does not decide', () => {
  assert.deepEqual(flaggedNames(installJobs(10, 10, 280)), []); // the average would be 100
  assert.deepEqual(flaggedNames(installJobs(1, 90, 90)), ['npm ci']);
});

test('links to a run where the step really was slow, with the time of that run', () => {
  for (const times of [[1, 90, 90], [1, 200]]) {
    const { flagged, slowestSteps } = findSlowSetup(installJobs(...times));
    for (const [step] of [flagged, slowestSteps]) {
      assert.notEqual(step.runId, 1, 'run 1 took only 1 second');
      assert.equal(step.exampleSeconds, times.at(-1));
      assert.match(step.url, new RegExp(`/runs/${step.runId}/`));
    }
  }
});

test('two workflows with the same name are judged apart', () => {
  const { flagged, savings } = findSlowSetup([
    makeJob({ runId: 1, workflowId: 3, steps: [install(200)] }),
    ...[2, 3, 4].map((runId) => makeJob({ runId, workflowId: 4, steps: [install(10)] })),
  ]);
  assert.deepEqual(flagged.map((step) => step.workflowId), [3]);
  assert.deepEqual(savings, [{ workflowId: 3, workflowName: 'CI', secondsPerRun: 100 }]);
});

test('jobs with different names are judged apart', () => {
  const { flagged } = findSlowSetup([
    makeJob({ name: 'linux', steps: [install(10)] }),
    makeJob({ name: 'windows', steps: [install(100)] }),
  ]);
  assert.deepEqual(flagged.map((step) => step.jobName), ['windows']);
});

test('the setup share is flagged setup time out of all job time', () => {
  const { setupShare } = findSlowSetup([
    makeJob({ seconds: 480, steps: [install(240)] }),
    makeJob({ name: 'lint', seconds: 240 }),
  ]);
  assert.equal(setupShare, 240 / 720);
});

test('the saving is half the setup time of the longest parallel job, averaged over the runs', () => {
  const { savings } = findSlowSetup([
    makeJob({ runId: 1, name: 'linux', steps: [install(100)] }),
    makeJob({ runId: 1, name: 'windows', steps: [install(200)] }), // side by side with linux
    makeJob({ runId: 2, name: 'windows', steps: [install(120)] }),
    makeJob({ runId: 3, name: 'docs', steps: [] }), // a run with nothing to save counts as 0
    makeJob({ runId: 4, workflowId: 4, workflowName: 'Lint', steps: [] }),
  ]);
  // windows has a median of 160, so it is flagged: (200 + 120 + 0) / 3 runs, then half.
  assert.deepEqual(savings.map((saving) => saving.workflowName), ['CI']);
  assert.ok(Math.abs(savings[0].secondsPerRun - 320 / 3 / 2) < 1e-9);
});

test('lists the three slowest steps of any kind', () => {
  const { slowestSteps } = findSlowSetup([makeJob({
    steps: [{ name: 'a', seconds: 5 }, { name: 'b', seconds: 90 }, { name: 'c', seconds: 40 }, { name: 'd', seconds: 60 }],
  })]);
  assert.deepEqual(slowestSteps.map((step) => [step.stepName, step.medianSeconds]), [['b', 90], ['d', 60], ['c', 40]]);
});

test('works without jobs, and ignores jobs without a time', () => {
  const nothing = { flagged: [], setupShare: 0, slowestSteps: [], savings: [] };
  assert.deepEqual(findSlowSetup([]), nothing);
  assert.deepEqual(findSlowSetup([makeJob({ seconds: null, steps: [install(100)] })]), nothing);
});
