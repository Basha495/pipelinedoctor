import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import BuildTimeline from './BuildTimeline.jsx';

const item = (runId, workflowName, start, minutes, result) => ({
  runId, attempt: 1, workflowId: workflowName, workflowName, startedAt: `2026-12-25T${start}:00Z`, minutes, result,
  url: `https://github.com/example/shop/actions/runs/${runId}/attempts/1`,
});
const timeline = [
  item(1, 'CI', '10:00', 30, 'flaky'),
  item(2, 'CI', '10:10', 30, 'passed'),
  item(3, 'Docs', '11:00', 5, 'outdated'),
];
const bars = () => screen.getAllByRole('link', { name: /^Build/ });

test('shows every build as a link to GitHub', () => {
  render(<BuildTimeline timeline={timeline} />);
  expect(bars().map((bar) => bar.getAttribute('href'))).toEqual(timeline.map((build) => build.url));
  expect(bars()[0].getAttribute('aria-label')).toContain('Likely random failure');
});

test('pointing at a build shows its details', () => {
  render(<BuildTimeline timeline={timeline} />);
  fireEvent.mouseEnter(bars()[2]);
  const details = screen.getByTestId('build-details').textContent;
  expect(details).toContain('Docs');
  expect(details).toContain('5 min');
  expect(details).toContain('Outdated');
});

test('a filter shows only one kind of build, and a second click shows all again', () => {
  render(<BuildTimeline timeline={timeline} />);
  const filter = screen.getByRole('button', { name: /outdated/i });
  fireEvent.click(filter);
  expect(filter.getAttribute('aria-pressed')).toBe('true');
  expect(bars()).toHaveLength(1);
  fireEvent.click(filter);
  expect(bars()).toHaveLength(3);
});

test('the arrow keys go from build to build, with one stop for the tab key', () => {
  render(<BuildTimeline timeline={timeline} />);
  expect(bars().map((bar) => bar.tabIndex)).toEqual([0, -1, -1]);
  bars()[0].focus();
  fireEvent.keyDown(bars()[0], { key: 'ArrowRight' });
  expect(document.activeElement).toBe(bars()[1]);
  fireEvent.keyDown(bars()[1], { key: 'ArrowLeft' });
  expect(document.activeElement).toBe(bars()[0]);
});

test('an older saved scan without a timeline shows nothing', () => {
  const { container } = render(<BuildTimeline />);
  expect(container.textContent).toBe('');
});
