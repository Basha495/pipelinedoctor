import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toAttempt, toJob, toProject } from '../src/github/normalize.js';

test('turns a GitHub project into ours, with a lower-case key', () => {
  const raw = { id: 1, full_name: 'Facebook/React', default_branch: 'main', html_url: 'https://github.com/Facebook/React' };
  assert.deepEqual(toProject(raw), {
    key: 'facebook/react',
    fullName: 'Facebook/React',
    defaultBranch: 'main',
    url: 'https://github.com/Facebook/React',
  });
});

const rawRun = {
  id: 7,
  run_attempt: 2,
  workflow_id: 3,
  name: 'CI',
  event: 'pull_request',
  head_branch: 'fix-bug',
  head_repository: { full_name: 'SomeFork/Vite' },
  head_sha: 'abc123',
  status: 'completed',
  conclusion: 'success',
  created_at: '2026-12-20T10:00:00Z',
  run_started_at: '2026-12-22T10:00:00Z',
  updated_at: '2026-12-22T10:12:00Z',
  html_url: 'https://github.com/vitejs/vite/actions/runs/7',
};

test('turns a GitHub run into an attempt, timed from run_started_at', () => {
  assert.deepEqual(toAttempt(rawRun, 'vitejs/vite'), {
    projectKey: 'vitejs/vite',
    runId: 7,
    attempt: 2,
    workflowId: 3,
    workflowName: 'CI',
    event: 'pull_request',
    headBranch: 'fix-bug',
    headRepo: 'somefork/vite', // lower case, like projectKey, so the two can be compared
    commitSha: 'abc123',
    status: 'completed',
    conclusion: 'success',
    runCreatedAt: new Date('2026-12-20T10:00:00Z'),
    startedAt: new Date('2026-12-22T10:00:00Z'),
    endedAt: new Date('2026-12-22T10:12:00Z'),
    durationMinutes: 12, // not two days, which is what created_at would give
    url: 'https://github.com/vitejs/vite/actions/runs/7',
  });
});

test('a deleted fork gives headRepo null', () => {
  assert.equal(toAttempt({ ...rawRun, head_repository: null }, 'vitejs/vite').headRepo, null);
  assert.equal(toAttempt({ ...rawRun, head_repository: undefined }, 'vitejs/vite').headRepo, null);
});

test('a workflow without a name shows its file instead', () => {
  const attempt = toAttempt({ ...rawRun, name: null, path: '.github/workflows/ci.yml' }, 'vitejs/vite');
  assert.equal(attempt.workflowName, '.github/workflows/ci.yml');
});

test('a run that is still going has no end or duration', () => {
  const attempt = toAttempt({ ...rawRun, status: 'in_progress', conclusion: null }, 'vitejs/vite');
  assert.equal(attempt.endedAt, null);
  assert.equal(attempt.durationMinutes, null);
});

const rawJob = {
  name: 'test (ubuntu)',
  html_url: 'https://github.com/vitejs/vite/actions/runs/7/job/9',
  conclusion: 'success',
  started_at: '2026-12-22T10:00:00Z',
  completed_at: '2026-12-22T10:05:00Z',
  steps: [
    { name: 'Install', started_at: '2026-12-22T10:00:00Z', completed_at: '2026-12-22T10:01:30Z' },
    { name: 'No start', started_at: null, completed_at: '2026-12-22T10:02:00Z' },
    { name: 'No end', started_at: '2026-12-22T10:02:00Z', completed_at: null },
    { name: 'Backwards', started_at: '2026-12-22T10:02:00Z', completed_at: '2026-12-22T10:01:00Z' },
    // Real GitHub data (electron/electron): a step that never really started, 2,026 years ago.
    { name: 'Year 1', started_at: '0001-01-01T00:00:00Z', completed_at: '2026-12-22T10:01:00Z' },
  ],
};

test('turns a GitHub job into our job and drops steps without usable times', () => {
  assert.deepEqual(toJob(rawJob, toAttempt(rawRun, 'vitejs/vite')), {
    runId: 7,
    workflowId: 3,
    workflowName: 'CI',
    attempt: 2,
    name: 'test (ubuntu)',
    url: 'https://github.com/vitejs/vite/actions/runs/7/job/9',
    conclusion: 'success',
    startedAt: new Date('2026-12-22T10:00:00Z'),
    endedAt: new Date('2026-12-22T10:05:00Z'),
    seconds: 300,
    steps: [{ name: 'Install', seconds: 90 }],
  });
});

test('shortens the long commit ID in the name of a step', () => {
  const times = { started_at: '2026-12-22T10:00:00Z', completed_at: '2026-12-22T10:01:00Z' };
  const names = ['Run lima-vm/setup@55627e31b78637bf254a8b2a14da8ea7d12564e5', 'Run actions/checkout@v4'];
  const steps = names.map((name) => ({ name, ...times }));
  const job = toJob({ ...rawJob, steps }, toAttempt(rawRun, 'vitejs/vite'));
  assert.deepEqual(job.steps.map((step) => step.name), ['Run lima-vm/setup@55627e3', 'Run actions/checkout@v4']);
});

test('a job without times or steps still works', () => {
  const job = toJob({ name: 'waiting', started_at: null, completed_at: null }, toAttempt(rawRun, 'vitejs/vite'));
  assert.equal(job.seconds, null);
  assert.deepEqual(job.steps, []);
});
