import { fireEvent, screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import { formatDate } from '../format.js';
import { fail, ok, openApp } from '../testHelpers.jsx';

const SCANS = 'GET /api/projects/vitejs/vite/scans';
const project = { fullName: 'vitejs/vite', url: 'https://github.com/vitejs/vite' };
const scanOn = (day, score, changes = {}) => ({
  id: `day-${day}`, status: 'done', startedAt: `2026-12-${day}T10:00:00Z`, finishedAt: `2026-12-${day}T10:01:00Z`,
  outcome: 'scored', score, grade: score >= 80 ? 'Healthy' : 'Needs attention', ...changes,
});
const failedScan = scanOn(25, null, { status: 'failed', outcome: null, grade: null });

test('shows the scores as a chart, oldest first, and as a table, newest first', async () => {
  openApp('/projects/vitejs/vite', { [SCANS]: ok({ project, scans: [scanOn(26, 95), failedScan, scanOn(24, 72)] }) });
  const chart = await screen.findByRole('img', { name: /score over time/i });
  expect(chart.getAttribute('aria-label')).toContain('72, 95');

  const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
  expect(rows).toHaveLength(3);
  expect(rows[0].textContent).toContain(formatDate('2026-12-26T10:00:00Z'));
  expect(rows[0].textContent).toMatch(/95.*Healthy/);
  expect(rows[1].textContent).toContain('Scan failed');
  expect(rows[2].textContent).toMatch(/72.*Needs attention/);
  expect(within(rows[0]).getByRole('link').getAttribute('href')).toBe('/scans/day-26');
});

test('one score is not a trend yet, so it explains what to do', async () => {
  openApp('/projects/vitejs/vite', { [SCANS]: ok({ project, scans: [failedScan, scanOn(24, 72)] }) });
  expect(await screen.findByText(/one score so far/i)).toBeTruthy();
  expect(screen.queryByRole('img', { name: /score over time/i })).toBe(null);
  expect(screen.getByRole('table')).toBeTruthy();
});

test('without any score it says so', async () => {
  openApp('/projects/vitejs/vite', { [SCANS]: ok({ project, scans: [failedScan] }) });
  expect(await screen.findByText(/no score yet/i)).toBeTruthy();
});

test('"Scan again" starts a new scan and opens it', async () => {
  const server = openApp('/projects/vitejs/vite', {
    [SCANS]: ok({ project, scans: [scanOn(24, 72)] }),
    'POST /api/scans': ok({ scanId: 's9' }, 202),
    'GET /api/scans/s9': ok({ id: 's9', fullName: 'vitejs/vite', status: 'running', stage: 'Starting' }),
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Scan again' }));
  expect(await screen.findByRole('heading', { name: 'Scanning vitejs/vite' })).toBeTruthy();
  expect(server.sent('POST /api/scans')[0].body).toEqual({ project: 'vitejs/vite' });
});

test('a refused scan is announced', async () => {
  openApp('/projects/vitejs/vite', {
    [SCANS]: ok({ project, scans: [scanOn(24, 72)] }),
    'POST /api/scans': fail(429, 'GITHUB_LIMIT', 'Try again after 2026-12-25 12:00 UTC.'),
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Scan again' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Try again after 2026-12-25 12:00 UTC.');
});

test('an unknown project says so', async () => {
  openApp('/projects/vitejs/vite', { [SCANS]: fail(404, 'PROJECT_NOT_FOUND', 'This project has not been scanned yet.') });
  expect(await screen.findByRole('heading', { name: 'Project not found' })).toBeTruthy();
  expect(screen.getByRole('alert').textContent).toContain('has not been scanned yet');
});
