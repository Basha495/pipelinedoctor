import assert from 'node:assert/strict';
import { test } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';

test('the sample is a finished scan of a real project, saved with its date', async () => {
  const reply = await request(createApp()).get('/api/sample');
  assert.equal(reply.status, 200);
  const { fullName, status, finishedAt, report } = reply.body;
  assert.deepEqual({ fullName, status, outcome: report.outcome }, { fullName: 'containerd/containerd', status: 'done', outcome: 'scored' });
  assert.ok(Date.parse(finishedAt) > Date.parse('2026-12-24'));
  assert.ok(report.coverage.finishedRuns >= 10);
});

test('the sample shows every kind of finding, each with real links', async () => {
  const { report } = (await request(createApp()).get('/api/sample')).body;
  const kinds = new Set(report.fixes.map((fix) => fix.type));
  assert.deepEqual([...kinds].sort(), ['flaky', 'setup', 'unneeded']);
  for (const { url } of report.fixes.flatMap((fix) => fix.evidence)) {
    assert.match(url, /^https:\/\/github\.com\/containerd\/containerd\/actions\/runs\/\d+/);
  }
});

test('the sample setup findings link to one job per build', async () => {
  const { report } = (await request(createApp()).get('/api/sample')).body;
  for (const fix of report.fixes.filter((item) => item.type === 'setup')) {
    const runIds = fix.evidence.map((item) => item.runId);
    assert.equal(new Set(runIds).size, runIds.length);
  }
});

test('the sample lists its workflows, and their runs add up', async () => {
  const { report } = (await request(createApp()).get('/api/sample')).body;
  assert.ok(report.workflows.length > 1);
  assert.equal(report.workflows.reduce((total, item) => total + item.runs, 0), report.coverage.finishedRuns);
});

test('the sample timeline marks the same problems as its findings', async () => {
  const { report } = (await request(createApp()).get('/api/sample')).body;
  const runsWith = (result) => new Set(report.timeline.filter((item) => item.result === result).map((item) => item.runId));
  assert.deepEqual(runsWith('flaky'), new Set(report.flaky.runs.map((run) => run.runId)));
  assert.deepEqual(runsWith('outdated'), new Set(report.unneeded.runs.map((run) => run.runId)));
  assert.equal(new Set(report.timeline.map((item) => item.runId)).size, report.coverage.finishedRuns);
});
