import { expect, test } from 'vitest';
import { toLanes } from './timelineRows.js';

const build = (runId, workflowId, minute, minutes) => ({
  runId, workflowId, workflowName: workflowId, minutes, startedAt: new Date(Date.UTC(2026, 11, 25, 10, minute)).toISOString(),
});

test('builds at the same time get their own row, and a free row is used again', () => {
  const { lanes } = toLanes([build(1, 'CI', 0, 20), build(2, 'CI', 10, 20), build(3, 'CI', 25, 5)]);
  expect(lanes).toHaveLength(1);
  expect(lanes[0].builds.map(({ row }) => row)).toEqual([0, 1, 0]);
  expect(lanes[0].rows).toBe(2);
});

test('places are percentages of the whole time', () => {
  const { lanes } = toLanes([build(1, 'CI', 0, 50), build(2, 'Docs', 50, 50)]);
  const [ci, docs] = lanes.map((lane) => lane.builds[0]);
  expect([ci.left, ci.width]).toEqual([0, 50]);
  expect([docs.left, docs.width]).toEqual([50, 50]);
});
