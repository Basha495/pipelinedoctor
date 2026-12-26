import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isBuildEvent, isFinished, isSetupStep, median } from '../src/analysis/rules.js';
import { makeAttempt } from './analysisHelpers.js';

test('only real build events count', () => {
  for (const event of ['push', 'pull_request', 'merge_group', 'schedule', 'workflow_dispatch']) {
    assert.equal(isBuildEvent(event), true, event);
  }
  for (const event of ['issue_comment', 'issues', 'pull_request_target', undefined]) {
    assert.equal(isBuildEvent(event), false, String(event));
  }
});

test('finished means a real result and a possible duration', () => {
  for (const conclusion of ['success', 'failure', 'timed_out', 'cancelled']) {
    assert.equal(isFinished(makeAttempt({ conclusion })), true, conclusion);
  }
  for (const conclusion of ['skipped', 'neutral', 'action_required', null]) {
    assert.equal(isFinished(makeAttempt({ conclusion })), false, String(conclusion));
  }
  for (const [durationMinutes, expected] of [[0, false], [-5, false], [null, false], [360, true], [361, false]]) {
    assert.equal(isFinished(makeAttempt({ durationMinutes })), expected, `${durationMinutes} minutes`);
  }
});

test('recognises install and setup steps, but not GitHub\'s own steps', () => {
  for (const name of [
    'npm ci', 'Run npm ci', 'Install dependencies', 'Setup Node', 'Set up Python',
    'Run actions/setup-node@v4', 'Run pnpm install',
  ]) {
    assert.equal(isSetupStep(name), true, name);
  }
  for (const name of ['Set up job', 'Post Setup Node', 'Post Run actions/setup-node@v4', 'Test installer', 'Run npm test', 'Build']) {
    assert.equal(isSetupStep(name), false, name);
  }
});

test('median is the middle value, or halfway between the middle two', () => {
  assert.equal(median([9, 1, 100]), 9);
  assert.equal(median([1, 2, 4, 100]), 3);
  const numbers = [3, 1, 2];
  median(numbers);
  assert.deepEqual(numbers, [3, 1, 2]);
});
