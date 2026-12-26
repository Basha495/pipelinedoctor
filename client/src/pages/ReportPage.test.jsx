import { act, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { expect, test, vi } from 'vitest';
import sample from '../../../server/src/sample/containerd-scan.json';
import unhealthy from '../fixtures/unhealthy.json';
import { formatDate } from '../format.js';
import { fail, fakeServer, OFFLINE, ok, openApp } from '../testHelpers.jsx';
import ReportPage from './ReportPage.jsx';

const SCAN = 'GET /api/scans/s1';
const done = {
  id: 's1', fullName: 'example/shop', status: 'done', stage: '', failure: null, report: unhealthy,
  startedAt: '2026-12-25T06:31:43Z', finishedAt: '2026-12-25T06:31:48Z',
};
const running = (stage) => ok({ ...done, status: 'running', stage, finishedAt: null, report: null });
const wait = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));

test('asks every 2 seconds, shows the stage, and stops when the scan is done', async () => {
  vi.useFakeTimers();
  const server = openApp('/scans/s1', { [SCAN]: [running('Reading the latest runs'), running('Checking re-runs'), ok(done)] });
  await wait(0);
  expect(screen.getByRole('heading', { name: 'Scanning example/shop' })).toBeTruthy();
  expect(screen.getByRole('status').textContent).toContain('Reading the latest runs');

  await wait(1999);
  expect(server.requests).toHaveLength(1);
  await wait(1);
  expect(server.requests).toHaveLength(2);
  expect(screen.getByRole('status').textContent).toContain('Checking re-runs');

  await wait(2000);
  expect(screen.getByRole('heading', { name: 'example/shop', level: 1 })).toBeTruthy();
  await wait(20_000);
  expect(server.requests).toHaveLength(3);
});

test('stops asking when the scan fails, and says why', async () => {
  vi.useFakeTimers();
  const failure = { code: 'GITHUB_FAILED', message: 'GitHub did not answer properly.' };
  const server = openApp('/scans/s1', { [SCAN]: [running('Checking re-runs'), ok({ ...done, status: 'failed', failure, report: null })] });
  await wait(2000);
  expect(screen.getByRole('alert').textContent).toContain('GitHub did not answer properly.');
  await wait(20_000);
  expect(server.requests).toHaveLength(2);
});

test('an unknown scan says so instead of loading forever', async () => {
  vi.useFakeTimers();
  const server = openApp('/scans/s1', { [SCAN]: fail(404, 'SCAN_NOT_FOUND', 'This scan was not found. It may have been deleted.') });
  await wait(20_000);
  expect(screen.getByRole('heading', { name: 'Scan not found' })).toBeTruthy();
  expect(screen.getByRole('link', { name: /projects/i }).getAttribute('href')).toBe('/');
  expect(server.requests).toHaveLength(1);
});

test('a lost connection stops the page, and "Try again" continues', async () => {
  openApp('/scans/s1', { [SCAN]: [OFFLINE, ok(done)] });
  expect((await screen.findByRole('alert')).textContent).toContain('server is running');
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('heading', { name: 'example/shop', level: 1 })).toBeTruthy();
});

// Going back several pages at once can lead from one scan straight to another.
test('the error of one scan does not hide the report of the next', async () => {
  fakeServer({ 'GET /api/scans/old': fail(404, 'SCAN_NOT_FOUND', 'This scan was not found.'), [SCAN]: ok(done) });
  const router = createMemoryRouter([{ path: '/scans/:id', element: <ReportPage /> }], { initialEntries: ['/scans/old'] });
  render(<RouterProvider router={router} />);
  expect(await screen.findByRole('heading', { name: 'Scan not found' })).toBeTruthy();
  await act(() => router.navigate('/scans/s1'));
  expect(await screen.findByRole('heading', { name: 'example/shop', level: 1 })).toBeTruthy();
});

test('leaving the page stops the questions', async () => {
  vi.useFakeTimers();
  const server = openApp('/scans/s1', { [SCAN]: running('Checking re-runs'), 'GET /api/projects': ok({ projects: [] }) });
  await wait(0);
  fireEvent.click(screen.getByRole('link', { name: 'PipelineDoctor' }));
  await wait(20_000);
  expect(server.sent(SCAN)).toHaveLength(1);
});

test('a finished report shows when it was made and links to the project', async () => {
  openApp('/scans/s1', { [SCAN]: ok(done) });
  const title = await screen.findByRole('heading', { name: 'example/shop', level: 1 });
  expect(title.closest('main').textContent).toContain(formatDate(done.finishedAt));
  expect(screen.getByRole('link', { name: /on github/i }).getAttribute('href')).toBe('https://github.com/example/shop');
  expect(screen.queryByText(/sample data/i)).toBe(null);
});

test('the diagnosis comes first, then the fixes, then the evidence', async () => {
  openApp('/scans/s1', { [SCAN]: ok(done) });
  await screen.findByRole('heading', { name: 'example/shop', level: 1 });
  const titles = screen.getAllByRole('heading', { level: 2 }).map((title) => title.textContent);
  expect(titles).toEqual([
    'Diagnosis', 'Fix these first', 'What if you fixed it?', 'Every build, over time', 'Ready-to-copy fixes', 'Workflows compared', 'What this is based on',
  ]);
});

test('a project without GitHub Actions gets an explanation instead of a report', async () => {
  const report = { ...unhealthy, outcome: 'no_actions', score: null, grade: null };
  openApp('/scans/s1', { [SCAN]: ok({ ...done, report }) });
  expect(await screen.findByRole('heading', { name: 'No GitHub Actions found' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'What this is based on' })).toBe(null);
});

test('the sample is labelled as sample data, with its date', async () => {
  const server = openApp('/sample', { 'GET /api/sample': ok(sample) });
  expect(await screen.findByRole('heading', { name: 'containerd/containerd', level: 1 })).toBeTruthy();
  expect(screen.getByText(/sample data/i).textContent).toContain(formatDate(sample.finishedAt));
  expect(server.requests).toEqual([{ name: 'GET /api/sample' }]);
});
