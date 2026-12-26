import { expect, test, vi } from 'vitest';
import { ApiError, deleteProject, getScan, listScans, startScan } from './api.js';
import { fail, fakeServer, OFFLINE, ok } from './testHelpers.jsx';

test('sends the right requests', async () => {
  const server = fakeServer({
    'POST /api/scans': ok({ scanId: 's1' }, 202),
    'GET /api/projects/vitejs/vite/scans': ok({ scans: [] }),
    'DELETE /api/projects/vitejs/vite': ok(null, 204),
  });
  expect(await startScan('vitejs/vite')).toEqual({ scanId: 's1' });
  expect(await listScans('vitejs', 'vite')).toEqual({ scans: [] });
  expect(await deleteProject('vitejs/vite')).toBe(null);
  expect(server.requests[0].body).toEqual({ project: 'vitejs/vite' });
});

// Without this, the page address /scans/..%2Fprojects would ask for /api/projects.
test('odd characters in the page address cannot turn one request into another', async () => {
  fakeServer({
    'GET /api/scans/..%2Fprojects': fail(404, 'SCAN_NOT_FOUND', 'This scan was not found.'),
    'GET /api/projects/a%2Fb/c%3Fd/scans': fail(400, 'BAD_PROJECT_NAME', 'This is not a project name.'),
  });
  await expect(getScan('../projects')).rejects.toMatchObject({ code: 'SCAN_NOT_FOUND' });
  await expect(listScans('a/b', 'c?d')).rejects.toMatchObject({ code: 'BAD_PROJECT_NAME' });
});

test('an error answer becomes an ApiError with its code and message', async () => {
  fakeServer({ 'POST /api/scans': fail(409, 'SCAN_RUNNING', 'vitejs/vite is already being scanned.') });
  const error = await startScan('vitejs/vite').catch((caught) => caught);
  expect(error).toBeInstanceOf(ApiError);
  expect([error.code, error.message]).toEqual(['SCAN_RUNNING', 'vitejs/vite is already being scanned.']);
});

test('no answer, or one that is not JSON, says to check the server', async () => {
  fakeServer({ 'POST /api/scans': OFFLINE });
  await expect(startScan('vitejs/vite')).rejects.toMatchObject({ code: 'NO_ANSWER', message: /server is running/ });
  // This is what the development server sends when Express is not running.
  vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
  await expect(startScan('vitejs/vite')).rejects.toMatchObject({ code: 'NO_ANSWER', message: /server is running/ });
});
