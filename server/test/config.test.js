import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadConfig } from '../src/config.js';

test('works with no settings at all', () => {
  assert.deepEqual(loadConfig({}), { port: 4000, mongodbUri: undefined, githubToken: undefined });
});

test('reads settings and removes spaces around them', () => {
  const config = loadConfig({ PORT: '5000', MONGODB_URI: 'mongodb://host/db', GITHUB_TOKEN: ' abc ' });
  assert.deepEqual(config, { port: 5000, mongodbUri: 'mongodb://host/db', githubToken: 'abc' });
});

test('blank lines in .env count as not set', () => {
  assert.deepEqual(loadConfig({ PORT: '', MONGODB_URI: '', GITHUB_TOKEN: ' ' }), loadConfig({}));
});

test('rejects a port that is not a valid number', () => {
  for (const PORT of ['abc', '0', '70000', '40.5']) {
    assert.throws(() => loadConfig({ PORT }), /PORT/);
  }
});
