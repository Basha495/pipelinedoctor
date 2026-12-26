import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseProjectName } from '../src/projectName.js';

const vite = { owner: 'vitejs', name: 'vite' };

test('accepts owner/name, with or without spaces around it', () => {
  assert.deepEqual(parseProjectName('vitejs/vite'), vite);
  assert.deepEqual(parseProjectName(' vitejs/vite '), vite);
});

test('accepts a pasted GitHub link', () => {
  for (const link of [
    'https://github.com/vitejs/vite',
    'https://github.com/vitejs/vite/',
    'https://github.com/vitejs/vite.git',
  ]) {
    assert.deepEqual(parseProjectName(link), vite, link);
  }
});

test('accepts dots, dashes and underscores in the project name', () => {
  assert.deepEqual(parseProjectName('my-org/my_app.js'), { owner: 'my-org', name: 'my_app.js' });
});

test('rejects anything else with 400 BAD_PROJECT_NAME', () => {
  const badNames = [
    '', 'vite', 'a/b/c', '../x', 'x/..', 'x/.', 'a b/c', 'a/b?c', 'https://example.com/a/b',
    `a/${'b'.repeat(101)}`, `${'a'.repeat(101)}/b`, undefined, null, 42, { owner: 'a' },
  ];
  for (const text of badNames) {
    assert.throws(
      () => parseProjectName(text),
      { status: 400, code: 'BAD_PROJECT_NAME' },
      `should reject ${JSON.stringify(text)}`,
    );
  }
});
