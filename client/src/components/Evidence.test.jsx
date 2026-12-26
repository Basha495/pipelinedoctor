import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import healthy from '../fixtures/healthy.json';
import unhealthy from '../fixtures/unhealthy.json';
import { formatDate } from '../format.js';
import Evidence from './Evidence.jsx';

const linksTo = (part) => [...document.querySelectorAll('a')].filter((link) => link.href.includes(part));

test('says how many builds and which dates the report is based on', () => {
  render(<Evidence report={unhealthy} />);
  const text = screen.getByRole('region', { name: 'What this is based on' }).textContent;
  expect(text).toContain('100 finished builds');
  expect(text).toContain(formatDate(unhealthy.coverage.from));
  expect(text).toContain(formatDate(unhealthy.coverage.to));
  expect(text).toContain('20 successful builds');
  expect(text).not.toContain('left out');
});

test('says how many builds could not be checked', () => {
  render(<Evidence report={{ ...unhealthy, coverage: { ...unhealthy.coverage, uncheckedRuns: 3 } }} />);
  expect(screen.getByText(/3 builds .*left out/)).toBeTruthy();
});

test('links every finding to its real build', () => {
  render(<Evidence report={unhealthy} />);
  for (const { runId } of [...unhealthy.flaky.runs, ...unhealthy.unneeded.runs]) {
    expect(linksTo(`/actions/runs/${runId}`).length, `build ${runId}`).toBeGreaterThan(0);
  }
  for (const { url } of unhealthy.setup.flagged) expect(linksTo(url).length).toBeGreaterThan(0);
});

test('names the jobs that failed most often and the slow steps', () => {
  render(<Evidence report={unhealthy} />);
  const { jobName, count } = unhealthy.flaky.failedJobs[0];
  expect(screen.getByRole('region').textContent).toContain(`${jobName} in CI failed ${count} times`);
  expect(screen.getAllByText('Install dependencies').length).toBeGreaterThan(0);
  expect(screen.getByRole('region').textContent).toContain('33% of the job');
});

test('says so when nothing was found, and what was not checked', () => {
  render(<Evidence report={healthy} />);
  expect(screen.getByText(/no checked build failed and then passed/i)).toBeTruthy();
  expect(screen.getByText(/no outdated builds were found.*default branch are not checked/i)).toBeTruthy();
  expect(screen.getByText(/no install or setup step/i)).toBeTruthy();
});

test('says nothing about setup steps when no steps were measured', () => {
  const coverage = { ...healthy.coverage, sampledRuns: 0 };
  render(<Evidence report={{ ...healthy, coverage, setup: { flagged: [], slowestSteps: [] } }} />);
  expect(screen.queryByText(/no install or setup step/i)).toBe(null);
  expect(screen.getAllByText('No steps were measured.')).toHaveLength(2);
});

test('works without any finished build', () => {
  const coverage = { from: null, to: null, finishedRuns: 0, uncheckedRuns: 0, sampledRuns: 0 };
  render(<Evidence report={{ ...healthy, coverage, setup: { flagged: [], slowestSteps: [] } }} />);
  expect(screen.getByText(/no finished builds/i)).toBeTruthy();
});
