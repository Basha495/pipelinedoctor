import assert from 'node:assert/strict';
import { test } from 'node:test';
import request from 'supertest';
import { Project } from '../src/models/Project.js';
import { Scan } from '../src/models/Scan.js';
import { startApp, useTestDatabase } from './appHelpers.js';
import { fakeGitHub } from './helpers.js';

useTestDatabase();

const url = 'https://github.com/vitejs/vite';
const report = { outcome: 'scored', score: 80, grade: 'Healthy' };

const createProject = () => Project.create({ key: 'vitejs/vite', fullName: 'vitejs/vite', defaultBranch: 'main', url });

// A finished scan of vitejs/vite, unless the test says otherwise.
const scanOn = (day, changes = {}) => ({
  projectKey: 'vitejs/vite',
  fullName: 'vitejs/vite',
  status: 'done',
  startedAt: new Date(`2026-12-${day}T10:00:00Z`),
  finishedAt: new Date(`2026-12-${day}T10:01:00Z`),
  report,
  ...changes,
});

function getScans(project) {
  const { app } = startApp(fakeGitHub());
  return request(app).get(`/api/projects/${project}/scans`);
}

test('gives the project and its scans, the newest first', async () => {
  await createProject();
  // Saved in another order than their dates.
  const middle = await Scan.create(scanOn(21, { status: 'failed', report: null }));
  const newest = await Scan.create(scanOn(22));
  const oldest = await Scan.create(scanOn(20));

  const reply = await getScans('vitejs/vite');
  assert.equal(reply.status, 200);
  assert.deepEqual(reply.body.project, { fullName: 'vitejs/vite', url });
  assert.deepEqual(reply.body.scans.map((scan) => [scan.id, scan.status]), [
    [newest.id, 'done'],
    [middle.id, 'failed'],
    [oldest.id, 'done'],
  ]);
});

test('a scan has its score and grade, but not its full report', async () => {
  await createProject();
  const saved = await Scan.create(scanOn(20));

  const reply = await getScans('vitejs/vite');
  assert.equal(reply.status, 200);
  // deepEqual also fails on extra fields, such as report.
  assert.deepEqual(reply.body.scans, [{
    id: saved.id,
    status: 'done',
    startedAt: '2026-12-20T10:00:00.000Z',
    finishedAt: '2026-12-20T10:01:00.000Z',
    outcome: 'scored',
    score: 80,
    grade: 'Healthy',
  }]);
});

test('scans of another project are not included', async () => {
  await createProject();
  const vite = await Scan.create(scanOn(20));
  await Scan.create(scanOn(21, { projectKey: 'facebook/react', fullName: 'facebook/react' }));

  const reply = await getScans('vitejs/vite');
  assert.equal(reply.status, 200);
  assert.deepEqual(reply.body.scans.map((scan) => scan.id), [vite.id]);
});

test('capitals in the address do not matter', async () => {
  await createProject();
  const vite = await Scan.create(scanOn(20));

  const reply = await getScans('VITEJS/Vite');
  assert.equal(reply.status, 200);
  assert.equal(reply.body.project.fullName, 'vitejs/vite');
  assert.deepEqual(reply.body.scans.map((scan) => scan.id), [vite.id]);
});

test('a running scan is included, without a score', async () => {
  await createProject();
  const running = await Scan.create(scanOn(20, { status: 'running', finishedAt: null, report: null }));

  const reply = await getScans('vitejs/vite');
  assert.equal(reply.status, 200);
  assert.equal(reply.body.scans.length, 1);
  const [{ id, status, score }] = reply.body.scans;
  assert.deepEqual({ id, status, score }, { id: running.id, status: 'running', score: null });
});

test('a project without scans gives an empty list', async () => {
  await createProject();

  const reply = await getScans('vitejs/vite');
  assert.equal(reply.status, 200);
  assert.deepEqual(reply.body.scans, []);
});

test('an unknown project is 404', async () => {
  const reply = await getScans('vitejs/vite');
  assert.equal(reply.status, 404);
  assert.equal(reply.body.error.code, 'PROJECT_NOT_FOUND');
});

test('a bad project name is 400', async () => {
  const reply = await getScans('a%20b/c');
  assert.equal(reply.status, 400);
  assert.equal(reply.body.error.code, 'BAD_PROJECT_NAME');
});
