import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { fail, OFFLINE, ok, openApp } from '../testHelpers.jsx';

const LIST = 'GET /api/projects';
const vite = {
  fullName: 'vitejs/vite',
  url: 'https://github.com/vitejs/vite',
  latestScan: {
    id: 's1', status: 'done', startedAt: '2026-12-25T06:31:43Z', finishedAt: '2026-12-25T06:31:48Z',
    outcome: 'scored', score: 41, grade: 'Unhealthy',
  },
};

function scanProject(name) {
  fireEvent.change(screen.getByLabelText('GitHub project'), { target: { value: name } });
  fireEvent.click(screen.getByRole('button', { name: 'Scan project' }));
}

test('entering a project starts a scan and opens it', async () => {
  const server = openApp('/', {
    [LIST]: ok({ projects: [] }),
    'POST /api/scans': ok({ scanId: 's7' }, 202),
    'GET /api/scans/s7': ok({ id: 's7', fullName: 'vitejs/vite', status: 'running', stage: 'Checking re-runs' }),
  });
  scanProject('vitejs/vite');
  expect(await screen.findByRole('heading', { name: 'Scanning vitejs/vite' })).toBeTruthy();
  expect(server.sent('POST /api/scans')).toEqual([{ name: 'POST /api/scans', body: { project: 'vitejs/vite' } }]);
});

test('a refused scan is announced, and you can try again', async () => {
  openApp('/', {
    [LIST]: ok({ projects: [] }),
    'POST /api/scans': fail(400, 'BAD_PROJECT_NAME', 'Enter a project as owner/name, for example vitejs/vite.'),
  });
  scanProject('vite');
  expect((await screen.findByRole('alert')).textContent).toContain('Enter a project as owner/name');
  expect(screen.getByRole('button', { name: 'Scan project' }).disabled).toBe(false);
  expect(screen.getByLabelText('GitHub project').value).toBe('vite');
});

test('without projects it explains what to do, and offers the sample', async () => {
  openApp('/', { [LIST]: ok({ projects: [] }) });
  expect(await screen.findByText(/no projects yet/i)).toBeTruthy();
  expect(screen.getByRole('link', { name: /open a sample report/i }).getAttribute('href')).toBe('/sample');
});

test('lists scanned projects with their result in words', async () => {
  const states = [
    ['a/running', { status: 'running' }, 'Scanning'],
    ['a/failed', { status: 'failed' }, 'Scan failed'],
    ['a/small', { status: 'done', outcome: 'not_enough_data' }, 'Not enough data'],
    ['a/none', { status: 'done', outcome: 'no_actions' }, 'No GitHub Actions'],
  ];
  const others = states.map(([fullName, scan]) => ({
    fullName, url: '', latestScan: { id: fullName, startedAt: '2026-12-25T06:00:00Z', score: null, grade: null, ...scan },
  }));
  openApp('/', { [LIST]: ok({ projects: [vite, ...others] }) });

  const row = (await screen.findByRole('link', { name: 'vitejs/vite' })).closest('li');
  expect(row.textContent).toMatch(/41.*Unhealthy/);
  expect(within(row).getByRole('link', { name: 'vitejs/vite' }).getAttribute('href')).toBe('/scans/s1');
  expect(within(row).getByRole('link', { name: /progress/i }).getAttribute('href')).toBe('/projects/vitejs/vite');
  for (const [fullName, , words] of states) {
    expect(screen.getByRole('link', { name: fullName }).closest('li').textContent).toContain(words);
  }
});

test('deleting asks first, and then removes the project', async () => {
  const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
  vi.stubGlobal('confirm', confirm);
  const server = openApp('/', {
    [LIST]: [ok({ projects: [vite] }), ok({ projects: [] })],
    'DELETE /api/projects/vitejs/vite': ok(null, 204),
  });
  const button = await screen.findByRole('button', { name: 'Delete vitejs/vite' });

  fireEvent.click(button);
  expect(confirm.mock.calls[0][0]).toContain('vitejs/vite');
  expect(server.sent('DELETE /api/projects/vitejs/vite')).toHaveLength(0);

  fireEvent.click(button);
  expect(await screen.findByText(/no projects yet/i)).toBeTruthy();
  expect(screen.getByText('vitejs/vite was deleted.')).toBeTruthy();
  expect(server.sent('DELETE /api/projects/vitejs/vite')).toHaveLength(1);
});

test('a refused delete says why, and keeps the project', async () => {
  vi.stubGlobal('confirm', () => true);
  openApp('/', {
    [LIST]: ok({ projects: [vite] }),
    'DELETE /api/projects/vitejs/vite': fail(409, 'SCAN_RUNNING', 'vitejs/vite is being scanned.'),
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Delete vitejs/vite' }));
  expect((await screen.findByRole('alert')).textContent).toContain('vitejs/vite is being scanned.');
  expect(screen.getByRole('link', { name: 'vitejs/vite' })).toBeTruthy();
});

test('when the server is not running, it says so and can try again', async () => {
  openApp('/', { [LIST]: [OFFLINE, ok({ projects: [vite] })] });
  expect((await screen.findByRole('alert')).textContent).toContain('server is running');
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('link', { name: 'vitejs/vite' })).toBeTruthy();
  await waitFor(() => expect(screen.queryByRole('alert')).toBe(null));
});
