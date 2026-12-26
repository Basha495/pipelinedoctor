import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inspect } from 'node:util';
import request from 'supertest';
import { AppError } from '../src/errors.js';
import { createGitHubClient } from '../src/github/client.js';
import { BuildAttempt } from '../src/models/BuildAttempt.js';
import { Project } from '../src/models/Project.js';
import { Scan } from '../src/models/Scan.js';
import { createScanService } from '../src/scans/scanService.js';
import { postScan, startApp, useTestDatabase } from './appHelpers.js';
import { fakeGitHub, rawJob, rawRun, rawRuns } from './helpers.js';

useTestDatabase();

// Eleven runs. The last one failed at first and passed on its second attempt.
const runs = [...rawRuns(10), rawRun({ id: 11, run_attempt: 2 })];
const getScan = (app, id) => request(app).get(`/api/scans/${id}`);

test('answers 202 at once, then scans in the background', async () => {
  const asked = Promise.withResolvers();
  const answer = Promise.withResolvers();
  const { app, finished } = startApp(fakeGitHub({
    runs,
    replies: {
      listJobs: () => {
        asked.resolve();
        return answer.promise;
      },
    },
  }));

  const started = await postScan(app, 'https://github.com/VITEJS/Vite');
  assert.equal(started.status, 202);
  await asked.promise;
  const running = await getScan(app, started.body.scanId);
  assert.equal(running.status, 200);
  assert.equal(running.body.status, 'running');
  assert.equal(running.body.stage, 'Reading job times');
  assert.equal(running.body.report, null);
  assert.equal(running.body.finishedAt, null);

  answer.resolve([rawJob()]);
  await finished();
  const { body: done } = await getScan(app, started.body.scanId);
  assert.equal(done.id, started.body.scanId);
  assert.equal(done.fullName, 'vitejs/vite');
  assert.equal(done.status, 'done');
  assert.equal(done.failure, null);
  assert.ok(new Date(done.finishedAt) >= new Date(done.startedAt));
  assert.equal(done.report.outcome, 'scored');
  assert.deepEqual(done.report.flaky.runs.map((run) => run.runId), [11]);
  assert.equal(done.report.fixes[0].evidence[0].url, 'https://github.com/vitejs/vite/actions/runs/11/attempts/1');
});

test('a second scan reuses the stored builds and stores no duplicates', async () => {
  const github = fakeGitHub({ runs });
  const { app, finished } = startApp(github);
  for (let scan = 1; scan <= 2; scan += 1) {
    assert.equal((await postScan(app, 'vitejs/vite')).status, 202);
    await finished();
    assert.equal(await Scan.countDocuments({ status: 'done' }), scan);
    assert.equal(await BuildAttempt.countDocuments(), 12); // 11 runs, and the first attempt of run 11
    assert.deepEqual(github.callsTo('getAttempt'), [[11, 1]]); // asked only during the first scan
  }
});

test('a build that was still going is read again by the next scan', async () => {
  let current = [rawRun({ id: 1, status: 'in_progress', conclusion: null })];
  const github = fakeGitHub({
    replies: {
      listRuns: () => current,
      getAttempt: () => rawRun({ id: 1, conclusion: 'failure' }),
    },
  });
  const { app, finished } = startApp(github);
  await postScan(app, 'vitejs/vite');
  await finished();
  current = [rawRun({ id: 1, run_attempt: 2 })]; // it failed, and somebody pressed "Re-run"
  await postScan(app, 'vitejs/vite');
  await finished();

  assert.deepEqual(github.callsTo('getAttempt'), [[1, 1]]);
  const stored = await BuildAttempt.find().sort({ attempt: 1 });
  assert.deepEqual(stored.map((build) => [build.attempt, build.status, build.conclusion]), [
    [1, 'completed', 'failure'],
    [2, 'completed', 'success'],
  ]);
});

test('when GitHub fails partway, the scan is marked failed and earlier scans stay', async () => {
  let broken = false;
  const { app, finished } = startApp(fakeGitHub({
    runs,
    replies: {
      listJobs: () => {
        if (broken) throw new AppError(502, 'GITHUB_FAILED', 'GitHub did not answer.');
        return [rawJob()];
      },
    },
  }));
  const first = await postScan(app, 'vitejs/vite');
  await finished();
  broken = true;
  const second = await postScan(app, 'vitejs/vite');
  await finished();

  const { body: failed } = await getScan(app, second.body.scanId);
  assert.equal(failed.status, 'failed');
  assert.deepEqual(failed.failure, { code: 'GITHUB_FAILED', message: 'GitHub did not answer.' });
  assert.equal(failed.report, null);
  assert.ok(failed.finishedAt);
  const { body: earlier } = await getScan(app, first.body.scanId);
  assert.equal(earlier.status, 'done');
  assert.equal(earlier.report.outcome, 'scored');
});

// A scan that stays "running" would block its project: no new scan, and no way to delete it.
test('when the database fails too, the scan is marked failed as soon as it works again', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const updateOne = Scan.updateOne.bind(Scan);
  let failuresLeft = 3;
  t.mock.method(Scan, 'updateOne', (...args) => {
    if (failuresLeft === 0) return updateOne(...args);
    failuresLeft -= 1;
    return { exec: async () => { throw new Error('the database is down'); } };
  });
  const { app, finished } = startApp(fakeGitHub({ runs }));
  const interrupted = await postScan(app, 'vitejs/vite');
  await finished();
  assert.equal((await getScan(app, interrupted.body.scanId)).body.status, 'failed');
  assert.equal(log.mock.callCount(), 3);

  assert.equal((await postScan(app, 'vitejs/vite')).status, 202);
  await finished();
});

test('a finished report is kept when only the answer of the database was lost', async (t) => {
  t.mock.method(console, 'error', () => {});
  const updateOne = Scan.updateOne.bind(Scan);
  t.mock.method(Scan, 'updateOne', (filter, changes) => ({
    exec: async () => {
      await updateOne(filter, changes).exec();
      if (changes.status === 'done') throw new Error('connection lost');
    },
  }));
  const { app, finished } = startApp(fakeGitHub({ runs }));
  const started = await postScan(app, 'vitejs/vite');
  await finished();
  const { body } = await getScan(app, started.body.scanId);
  assert.equal(body.status, 'done');
  assert.equal(body.failure, null);
  assert.equal(body.report.outcome, 'scored');
});

test('a bug during a scan is logged, but its details are not shown', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const { app, finished } = startApp(fakeGitHub({
    runs,
    replies: { listJobs: () => { throw new TypeError('private detail'); } },
  }));
  const started = await postScan(app, 'vitejs/vite');
  await finished();
  const { body } = await getScan(app, started.body.scanId);
  assert.equal(body.status, 'failed');
  assert.equal(body.failure.code, 'INTERNAL');
  assert.ok(!JSON.stringify(body).includes('private detail'));
  assert.equal(log.mock.callCount(), 1);
});

test('requests at the same moment start only one scan, whatever the capitals', async () => {
  const gate = Promise.withResolvers();
  const { app, finished } = startApp(fakeGitHub({ replies: { listRuns: () => gate.promise } }));
  const names = ['vitejs/vite', 'VITEJS/Vite', 'ViteJS/vite', 'vitejs/VITE', 'https://github.com/vitejs/vite'];
  const replies = await Promise.all(names.map((name) => postScan(app, name)));
  assert.deepEqual(replies.map((reply) => reply.status).sort(), [202, 409, 409, 409, 409]);
  const refused = replies.find((reply) => reply.status === 409);
  assert.equal(refused.body.error.code, 'SCAN_RUNNING');
  assert.match(refused.body.error.message, /vitejs\/vite/);

  gate.resolve(runs);
  await finished();
  assert.equal(await Scan.countDocuments(), 1);
  assert.equal(await Project.countDocuments(), 1);
  // Once that scan is over, the project can be scanned again.
  assert.equal((await postScan(app, 'vitejs/vite')).status, 202);
  await finished();
});

test('refuses with 429 when GitHub allows too few requests for a whole scan', async () => {
  for (const [hasToken, needed] of [[false, 31], [true, 91]]) {
    const { app } = startApp(fakeGitHub({ runs, hasToken, remaining: needed - 1 }));
    const refused = await postScan(app, 'vitejs/vite');
    assert.equal(refused.status, 429);
    assert.equal(refused.body.error.code, 'GITHUB_LIMIT');
    assert.match(refused.body.error.message, /\d\d:\d\d UTC/);
    assert.ok(Number(refused.headers['retry-after']) > 500);
  }
  assert.equal(await Scan.countDocuments(), 0);
  assert.equal(await Project.countDocuments(), 0);

  // Exactly enough is fine, and so is a GitHub that doesn't say how many are left.
  for (const remaining of [31, null]) {
    const { app, finished } = startApp(fakeGitHub({ runs, remaining }));
    assert.equal((await postScan(app, 'vitejs/vite')).status, 202);
    await finished();
  }
});

test('a bad name or an unknown project starts nothing', async () => {
  const notFound = () => { throw new AppError(404, 'PROJECT_NOT_FOUND', 'No such project.'); };
  const { app } = startApp(fakeGitHub({ replies: { getProject: notFound } }));
  for (const project of ['vite', '', undefined, 42]) {
    const refused = await postScan(app, project);
    assert.equal(refused.status, 400);
    assert.equal(refused.body.error.code, 'BAD_PROJECT_NAME');
  }
  assert.equal((await request(app).post('/api/scans')).status, 400); // no body at all
  assert.equal((await postScan(app, 'nobody/nothing')).status, 404);
  assert.equal(await Scan.countDocuments(), 0);
});

test('a project without GitHub Actions finishes with a report that says so', async () => {
  const { app, finished } = startApp(fakeGitHub({ runs: [] }));
  const started = await postScan(app, 'vitejs/vite');
  await finished();
  const { body } = await getScan(app, started.body.scanId);
  assert.equal(body.status, 'done');
  assert.equal(body.report.outcome, 'no_actions');
});

test('an unknown or mistyped scan address is 404', async () => {
  const { app } = startApp(fakeGitHub());
  for (const id of ['nonsense', 'abcdefghijkl', '676b0f0f0f0f0f0f0f0f0f0f']) {
    const reply = await getScan(app, id);
    assert.equal(reply.status, 404);
    assert.equal(reply.body.error.code, 'SCAN_NOT_FOUND');
  }
});

test('recover() marks scans that a crash left running as failed', async () => {
  const startedAt = new Date();
  const interrupted = await Scan.create({ projectKey: 'a/a', fullName: 'a/a', status: 'running', startedAt });
  const finished = await Scan.create({ projectKey: 'b/b', fullName: 'b/b', status: 'done', startedAt });
  const github = fakeGitHub({ runs });
  await createScanService({ github }).recover();

  const { app } = startApp(github);
  const { body } = await getScan(app, interrupted.id);
  assert.equal(body.status, 'failed');
  assert.equal(body.failure.code, 'SCAN_INTERRUPTED');
  assert.ok(body.failure.message && body.finishedAt);
  assert.equal((await getScan(app, finished.id)).body.status, 'done');
});

test('the token never reaches an answer, the database or the log', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const token = 'secret-test-token';
  // GitHub finds the project. Then the connection breaks, with the token in the error.
  const fetch = async (url) => {
    if (!url.endsWith('/repos/vitejs/vite')) throw new Error(`broken: Bearer ${token}`);
    return Response.json({ full_name: 'vitejs/vite', default_branch: 'main', html_url: 'https://github.com/vitejs/vite' });
  };
  const { app, finished } = startApp(createGitHubClient({ fetch, token }));
  const started = await postScan(app, 'vitejs/vite');
  await finished();
  const answer = await getScan(app, started.body.scanId);
  assert.equal(answer.body.status, 'failed');
  assert.equal(answer.body.failure.code, 'GITHUB_FAILED');

  const stored = await Promise.all([Project, Scan, BuildAttempt].map((model) => model.find().lean()));
  const everything = inspect([started.body, answer.body, stored, log.mock.calls], { depth: null });
  assert.ok(everything.includes('vitejs/vite'));
  assert.ok(!everything.includes(token));
});
