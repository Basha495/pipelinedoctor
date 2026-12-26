import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { createGitHubClient } from '../src/github/client.js';
import { toAttempt } from '../src/github/normalize.js';
import { collectBuilds, mapLimit, requestsNeeded } from '../src/scans/collect.js';
import { fakeGitHub, rawJob, rawRun, rawRuns } from './helpers.js';

const project = { key: 'vitejs/vite', fullName: 'vitejs/vite', defaultBranch: 'main' };
const nothingStored = async () => [];
const collect = (github, findStored = nothingStored) => collectBuilds({ github, project, findStored });
const idsOf = (calls) => calls.map(([runId]) => runId);

test('collects the runs, their earlier attempts and a sample of jobs', async () => {
  const github = fakeGitHub({ runs: [rawRun({ id: 1 }), rawRun({ id: 2, run_attempt: 2 })] });
  const { attempts, jobs, failedJobs, uncheckedRunIds } = await collect(github);
  assert.deepEqual(
    attempts.map((attempt) => [attempt.runId, attempt.attempt, attempt.conclusion]),
    [[1, 1, 'success'], [2, 2, 'success'], [2, 1, 'failure']],
  );
  assert.deepEqual(jobs.map((job) => [job.runId, job.attempt, job.workflowName, job.seconds]), [[1, 1, 'CI', 600], [2, 2, 'CI', 600]]);
  assert.deepEqual(failedJobs, []);
  assert.deepEqual(uncheckedRunIds, []);
});

test('stays within the limits, which are smaller without a token', async () => {
  const runs = rawRuns(40, { run_attempt: 2 });
  const countRequests = async (hasToken) => {
    const github = fakeGitHub({ runs, hasToken });
    await collect(github);
    const jobRequests = github.callsTo('listJobs');
    return {
      earlierAttempts: github.callsTo('getAttempt').length,
      sampledRuns: jobRequests.filter(([, attempt]) => attempt === 2).length,
      failedAttempts: jobRequests.filter(([, attempt]) => attempt === 1).length,
      total: github.calls.length,
    };
  };
  assert.deepEqual(await countRequests(true), { earlierAttempts: 30, sampledRuns: 20, failedAttempts: 10, total: 61 });
  assert.deepEqual(await countRequests(false), { earlierAttempts: 10, sampledRuns: 10, failedAttempts: 0, total: 21 });
});

test('the number of requests a scan can need covers the worst case', async () => {
  const runs = rawRuns(40, { run_attempt: 2 });
  for (const token of [undefined, 'test-token']) {
    let requests = 0;
    const fetch = async (url) => {
      requests += 1;
      const { pathname, searchParams } = new URL(url);
      if (pathname.endsWith('/actions/runs')) return Response.json({ workflow_runs: runs });
      if (!pathname.endsWith('/jobs')) {
        const id = Number(pathname.split('/').at(-3));
        return Response.json(rawRun({ id, run_attempt: 1, conclusion: 'failure' }));
      }
      // GitHub gives up on every long list of jobs, so each one is asked for twice.
      if (searchParams.get('per_page') === '100') return new Response('', { status: 502 });
      return Response.json({ jobs: [rawJob()] });
    };
    const github = createGitHubClient({ fetch, token });
    await collect(github);
    assert.equal(requests, token ? 91 : 31);
    assert.equal(requestsNeeded(github.hasToken), requests);
  }
});

test('sends at most 5 requests at the same time', async () => {
  let active = 0;
  let most = 0;
  const slowly = (reply) => async (...args) => {
    active += 1;
    most = Math.max(most, active);
    await sleep(5);
    active -= 1;
    return reply(...args);
  };
  await collect(fakeGitHub({
    runs: rawRuns(20, { run_attempt: 2 }),
    hasToken: true,
    replies: {
      getAttempt: slowly((owner, name, id, n) => rawRun({ id, run_attempt: n, conclusion: 'failure' })),
      listJobs: slowly(() => [rawJob()]),
    },
  }));
  assert.equal(most, 5);
});

test('a run whose earlier attempts do not all fit is left unchecked, not half read', async () => {
  const github = fakeGitHub({
    runs: [
      rawRun({ id: 1, run_attempt: 9 }), // needs 8 of the 10 requests
      rawRun({ id: 2, run_attempt: 5 }), // needs 4, which is too many
      rawRun({ id: 3, run_attempt: 3 }), // needs 2, which still fits
    ],
  });
  const { uncheckedRunIds } = await collect(github);
  assert.deepEqual(uncheckedRunIds, [2]);
  const asked = idsOf(github.callsTo('getAttempt'));
  assert.equal(asked.length, 10);
  assert.ok(!asked.includes(2));
});

test('a run whose attempts are deleted during the scan is left unchecked, and the scan goes on', async () => {
  const github = fakeGitHub({
    runs: [rawRun({ id: 1, run_attempt: 3 }), rawRun({ id: 2, run_attempt: 2 })],
    replies: {
      getAttempt: (owner, name, id, n) =>
        (id === 1 && n === 2 ? null : rawRun({ id, run_attempt: n, conclusion: 'failure' })),
    },
  });
  const { attempts, uncheckedRunIds } = await collect(github);
  assert.deepEqual(uncheckedRunIds, [1]);
  // Attempt 1 of run 1 is left out too, because half of the attempts could tell a wrong story.
  assert.deepEqual(attempts.map((attempt) => `${attempt.runId}/${attempt.attempt}`).sort(), ['1/3', '2/1', '2/2']);
});

test('reads re-runs that ended in success first, because those are likely flaky', async () => {
  const failedAgain = rawRuns(10, { run_attempt: 2, conclusion: 'failure' });
  const passed = rawRuns(10, { run_attempt: 2 }, 11);
  const github = fakeGitHub({ runs: [...failedAgain, ...passed] });
  const { uncheckedRunIds } = await collect(github);
  assert.deepEqual(idsOf(github.callsTo('getAttempt')), passed.map((run) => run.id));
  assert.deepEqual(uncheckedRunIds, failedAgain.map((run) => run.id));
});

test('does not read stored attempts again, and does not count them twice', async () => {
  const github = fakeGitHub({ runs: [rawRun({ id: 1, run_attempt: 3 }), rawRun({ id: 2 })] });
  const stored = [
    toAttempt(rawRun({ id: 1, run_attempt: 1, conclusion: 'failure' }), project.key),
    toAttempt(rawRun({ id: 1, run_attempt: 3 }), project.key), // also in GitHub's list of runs
  ];
  const askedFor = [];
  const { attempts } = await collect(github, async (runIds) => {
    askedFor.push(runIds);
    return stored;
  });
  assert.deepEqual(askedFor, [[1]]); // run 2 has no earlier attempts
  assert.deepEqual(github.callsTo('getAttempt'), [[1, 2]]);
  assert.deepEqual(attempts.map((attempt) => `${attempt.runId}/${attempt.attempt}`).sort(), ['1/1', '1/2', '1/3', '2/1']);
});

test('samples the newest successful builds, whatever order GitHub sends', async () => {
  const github = fakeGitHub({ runs: rawRuns(12).reverse() });
  await collect(github);
  assert.deepEqual(idsOf(github.callsTo('listJobs')), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('does not sample failed, unfinished, skipped or impossible runs', async () => {
  const github = fakeGitHub({
    runs: [
      rawRun({ id: 1, conclusion: 'failure' }),
      rawRun({ id: 2, status: 'in_progress', conclusion: null }),
      rawRun({ id: 3, conclusion: 'skipped' }),
      rawRun({ id: 4, minutes: 0 }),
      rawRun({ id: 5 }),
    ],
  });
  await collect(github);
  assert.deepEqual(idsOf(github.callsTo('listJobs')), [5]);
});

test('does not sample workflows that usually take under a minute', async () => {
  const github = fakeGitHub({
    runs: [
      ...rawRuns(20, { workflow_id: 8, minutes: 0.5 }), // the newest, but too short to matter
      rawRun({ id: 21, workflow_id: 8, minutes: 9 }), // one long run doesn't change what is usual
      ...rawRuns(3, {}, 22),
    ],
  });
  await collect(github);
  assert.deepEqual(idsOf(github.callsTo('listJobs')), [22, 23, 24]);
});

test('reads the jobs of failed attempts only for runs that later succeeded', async () => {
  const github = fakeGitHub({
    hasToken: true,
    runs: [
      rawRun({ id: 1, run_attempt: 2 }), // failed, then passed
      rawRun({ id: 2, run_attempt: 2, conclusion: 'failure' }), // failed twice
      rawRun({ id: 3, conclusion: 'failure' }), // failed once
    ],
  });
  const { failedJobs } = await collect(github);
  // Attempt 2 of run 1 is the sample of successful runs; attempt 1 is the failure.
  assert.deepEqual(github.callsTo('listJobs'), [[1, 2], [1, 1]]);
  assert.deepEqual(failedJobs.map((job) => [job.runId, job.attempt]), [[1, 1]]);
});

test('spends no requests on bot runs, but keeps them in the list', async () => {
  const github = fakeGitHub({ hasToken: true, runs: rawRuns(3, { event: 'issue_comment', run_attempt: 2 }) });
  const { attempts } = await collect(github);
  assert.equal(attempts.length, 3);
  assert.deepEqual(github.calls, [['listRuns']]);
});

test('mapLimit keeps the results in the order of the items', async () => {
  const doubled = await mapLimit([30, 5, 15, 1], 2, async (ms) => {
    await sleep(ms);
    return ms * 2;
  });
  assert.deepEqual(doubled, [60, 10, 30, 2]);
  assert.deepEqual(await mapLimit([], 2, () => assert.fail('nothing to do')), []);
});

test('mapLimit starts nothing new after a failure', async () => {
  const started = [];
  const work = mapLimit([1, 2, 3, 4, 5, 6], 2, async (n) => {
    started.push(n);
    await sleep(n === 1 ? 1 : 10);
    if (n === 1) throw new Error('broken');
  });
  await assert.rejects(work, /broken/);
  await sleep(30);
  assert.deepEqual(started, [1, 2]);
});
