import assert from 'node:assert/strict';
import { test } from 'node:test';
import request from 'supertest';
import { AppError } from '../src/errors.js';
import { BuildAttempt } from '../src/models/BuildAttempt.js';
import { Scan } from '../src/models/Scan.js';
import { postScan, startApp, useTestDatabase } from './appHelpers.js';
import { fakeGitHub, rawRuns } from './helpers.js';

useTestDatabase();

const runs = rawRuns(10); // ten healthy runs, so the score is 100
const listProjects = async (app) => (await request(app).get('/api/projects')).body.projects;

async function scanNow({ app, finished }, project) {
  const reply = await postScan(app, project);
  assert.equal(reply.status, 202);
  await finished();
  return reply.body.scanId;
}

test('lists every project with its newest scan, the latest first', async () => {
  let broken = false;
  const server = startApp(fakeGitHub({
    replies: {
      listRuns: () => {
        if (broken) throw new AppError(502, 'GITHUB_FAILED', 'GitHub did not answer.');
        return runs;
      },
    },
  }));
  assert.deepEqual(await listProjects(server.app), []);

  await scanNow(server, 'vitejs/vite');
  const react = await scanNow(server, 'facebook/react');
  broken = true;
  const vite = await scanNow(server, 'vitejs/vite');

  const projects = await listProjects(server.app);
  assert.deepEqual(projects.map((project) => [project.fullName, project.url]), [
    ['vitejs/vite', 'https://github.com/vitejs/vite'],
    ['facebook/react', 'https://github.com/facebook/react'],
  ]);
  const [viteScan, reactScan] = projects.map((project) => project.latestScan);
  assert.deepEqual([viteScan.id, viteScan.status, viteScan.score], [vite, 'failed', null]);
  const { id, status, outcome, score, grade } = reactScan;
  assert.deepEqual({ id, status, outcome, score, grade }, { id: react, status: 'done', outcome: 'scored', score: 100, grade: 'Healthy' });
  assert.ok(reactScan.startedAt && reactScan.finishedAt);
  assert.ok(!('report' in reactScan), 'the list does not need the full report');
});

test('deleting a project removes its scans and builds, and nothing else', async () => {
  const server = startApp(fakeGitHub({ runs }));
  await scanNow(server, 'vitejs/vite');
  await scanNow(server, 'facebook/react');

  const reply = await request(server.app).delete('/api/projects/VITEJS/Vite');
  assert.equal(reply.status, 204);
  for (const model of [Scan, BuildAttempt]) {
    assert.equal(await model.countDocuments({ projectKey: 'vitejs/vite' }), 0);
    assert.notEqual(await model.countDocuments({ projectKey: 'facebook/react' }), 0);
  }
  assert.deepEqual((await listProjects(server.app)).map((project) => project.fullName), ['facebook/react']);
});

test('a project can not be deleted while it is being scanned', async () => {
  const gate = Promise.withResolvers();
  const { app, finished } = startApp(fakeGitHub({ replies: { listRuns: () => gate.promise } }));
  await postScan(app, 'vitejs/vite');
  const refused = await request(app).delete('/api/projects/vitejs/vite');
  assert.equal(refused.status, 409);
  assert.equal(refused.body.error.code, 'SCAN_RUNNING');

  gate.resolve(runs);
  await finished();
  assert.equal(await Scan.countDocuments({ status: 'done' }), 1);
  assert.equal((await request(app).delete('/api/projects/vitejs/vite')).status, 204);
});

test('deleting an unknown project is 404, and a bad name is 400', async () => {
  const { app } = startApp(fakeGitHub());
  const unknown = await request(app).delete('/api/projects/vitejs/vite');
  assert.equal(unknown.status, 404);
  assert.equal(unknown.body.error.code, 'PROJECT_NOT_FOUND');
  const bad = await request(app).delete('/api/projects/a%20b/c');
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.code, 'BAD_PROJECT_NAME');
});
