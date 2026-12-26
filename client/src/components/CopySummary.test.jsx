import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import healthy from '../fixtures/healthy.json';
import notEnoughData from '../fixtures/notEnoughData.json';
import unhealthy from '../fixtures/unhealthy.json';
import { formatDate } from '../format.js';
import { ok, openApp } from '../testHelpers.jsx';
import CopySummary from './CopySummary.jsx';

const FINISHED = '2026-12-25T06:31:48Z';
const scanWith = (report) => ({ id: 's1', fullName: 'example/shop', status: 'done', finishedAt: FINISHED, report });
const show = (report) => render(<CopySummary scan={scanWith(report)} />);
const clickCopy = () => fireEvent.click(screen.getByRole('button', { name: 'Copy summary' }));

// Replaces the clipboard of the browser. testSetup.js puts the real one back after each test.
function fakeClipboard(writeText = vi.fn(async () => {})) {
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  return writeText;
}

// Clicks the button and gives back the text that was copied.
async function copiedTextOf(report) {
  const writeText = fakeClipboard();
  show(report);
  clickCopy();
  await screen.findByText('Copied');
  return writeText.mock.calls[0][0];
}

async function expectFailure() {
  const { textContent } = await screen.findByRole('alert');
  expect(textContent).toContain('The summary could not be copied');
  expect(textContent).toMatch(/select the text on this page/i);
  expect(screen.queryByText('Copied')).toBe(null);
}

test('copies the score, the wasted time and only the first three fixes', async () => {
  expect(await copiedTextOf(unhealthy)).toBe([
    'PipelineDoctor report for example/shop',
    'Score: 41 of 100, Unhealthy',
    'Estimated build time wasted: 3 h 51 min in 100 finished builds',
    'Fix these first:',
    '1. Speed up the "Install dependencies" step in CI (saves about 1 h 59 min)',
    '2. Fix the likely random failures of "test" in CI (saves about 1 h 49 min)',
    '3. Speed up the "Install dependencies" step in End-to-end (saves about 1 h 16 min)',
    `Scanned on ${formatDate(FINISHED)}`,
  ].join('\n'));
});

test('without a score, the text says that there is not enough data', async () => {
  expect(await copiedTextOf(notEnoughData)).toBe([
    'PipelineDoctor report for example/shop',
    'Score: not enough data',
    'Estimated build time wasted: 9 min in 4 finished builds',
    'Fix these first:',
    '1. Fix the likely random failures of "test" in CI (saves about 9 min)',
    `Scanned on ${formatDate(FINISHED)}`,
  ].join('\n'));
});

test('without fixes, the text has no list of fixes', async () => {
  expect(await copiedTextOf(healthy)).toBe([
    'PipelineDoctor report for example/shop',
    'Score: 100 of 100, Healthy',
    'Estimated build time wasted: 0 min in 40 finished builds',
    `Scanned on ${formatDate(FINISHED)}`,
  ].join('\n'));
});

test('says "Copied" only after a click', async () => {
  fakeClipboard();
  show(unhealthy);
  expect(screen.queryByRole('status')).toBe(null);
  clickCopy();
  expect((await screen.findByRole('status')).textContent).toContain('Copied');
});

test('says so when the browser refuses to copy', async () => {
  fakeClipboard(vi.fn().mockRejectedValue(new Error('Not allowed')));
  show(unhealthy);
  clickCopy();
  await expectFailure();
});

test('says the same when the page has no clipboard', async () => {
  vi.stubGlobal('navigator', {});
  show(unhealthy);
  clickCopy();
  await expectFailure();
});

test('a second click copies again', async () => {
  const writeText = fakeClipboard();
  show(unhealthy);
  clickCopy();
  await screen.findByText('Copied');
  clickCopy();
  expect(await screen.findByText('Copied')).toBeTruthy();
  expect(writeText).toHaveBeenCalledTimes(2);
});

test('a second click works after a failure', async () => {
  fakeClipboard(vi.fn().mockRejectedValueOnce(new Error('Not allowed')).mockResolvedValue());
  show(unhealthy);
  clickCopy();
  await expectFailure();
  clickCopy();
  expect(await screen.findByText('Copied')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBe(null);
});

test('the report page shows the button between the fixes and the evidence', async () => {
  openApp('/scans/s1', { 'GET /api/scans/s1': ok(scanWith(unhealthy)) });
  const button = await screen.findByRole('button', { name: 'Copy summary' });
  const isBefore = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  expect(isBefore(screen.getByRole('heading', { name: 'Fix these first' }), button)).toBe(true);
  expect(isBefore(button, screen.getByRole('heading', { name: 'What this is based on' }))).toBe(true);
});
