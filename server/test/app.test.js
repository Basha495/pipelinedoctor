import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { AppError, handleErrors } from '../src/errors.js';

// A tiny app whose only route throws, to see what the error handler sends.
function appThatThrows(error) {
  const app = express();
  app.get('/', () => {
    throw error;
  });
  app.use(handleErrors);
  return app;
}

test('health check says ok', async () => {
  const response = await request(createApp()).get('/api/health');
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { status: 'ok' });
});

test('an unknown API route is 404 NOT_FOUND', async () => {
  const response = await request(createApp()).get('/api/nothing-here');
  assert.equal(response.status, 404);
  assert.equal(response.body.error.code, 'NOT_FOUND');
  assert.ok(response.body.error.message);
});

test('malformed JSON is 400 BAD_JSON', async () => {
  const response = await request(createApp())
    .post('/api/health')
    .set('Content-Type', 'application/json')
    .send('{"project": ');
  assert.equal(response.status, 400);
  assert.equal(response.body.error.code, 'BAD_JSON');
});

test('a request body that is too large is a 413 in our error format', async () => {
  const response = await request(createApp())
    .post('/api/health')
    .send({ project: 'x'.repeat(200_000) });
  assert.equal(response.status, 413);
  assert.equal(response.body.error.code, 'BAD_REQUEST');
});

test('an AppError sends its own status, code, message and headers', async () => {
  const error = new AppError(429, 'GITHUB_LIMIT', 'Try again later.', { 'Retry-After': '60' });
  const response = await request(appThatThrows(error)).get('/');
  assert.equal(response.status, 429);
  assert.deepEqual(response.body, { error: { code: 'GITHUB_LIMIT', message: 'Try again later.' } });
  assert.equal(response.headers['retry-after'], '60');
});

test('an unexpected error is 500 INTERNAL, logged but not shown to the user', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const response = await request(appThatThrows(new Error('database password is 123'))).get('/');
  assert.equal(response.status, 500);
  assert.equal(response.body.error.code, 'INTERNAL');
  assert.ok(!response.text.includes('password'));
  assert.equal(log.mock.callCount(), 1);
});
