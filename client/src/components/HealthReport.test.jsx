import { render, screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import healthy from '../fixtures/healthy.json';
import notEnoughData from '../fixtures/notEnoughData.json';
import unhealthy from '../fixtures/unhealthy.json';
import { formatMinutes } from '../format.js';
import HealthReport from './HealthReport.jsx';

// Shows the report and gives back all of its text.
const show = (report) => render(<HealthReport report={report} />).container.textContent;
const listNamed = (name) => screen.queryByRole('list', { name });
const itemsOf = (name) => within(listNamed(name)).getAllByRole('listitem');

test('shows the score and its grade', () => {
  expect(show(unhealthy)).toContain('41 of 100');
  expect(screen.getByText('Unhealthy')).toBeTruthy();
});

test('shows how the score was calculated: 100 - 30 - 4 - 25 = 41', () => {
  show(unhealthy);
  const [start, flaky, unneeded, setup] = itemsOf('How the score was calculated').map((item) => item.textContent);
  expect(start).toContain('100');
  expect(flaky).toMatch(/random failures.*30/i);
  expect(unneeded).toMatch(/outdated builds.*4/i);
  expect(setup).toMatch(/setup.*25/i);
});

test('gives the wasted minutes and the possible saving as estimates', () => {
  const text = show(unhealthy);
  expect(text).toContain('3 h 51 min'); // 231 minutes wasted
  expect(text).toContain('3 h 15 min'); // 195 minutes that caching could save
  expect(text).toMatch(/estimated/i);
});

test('does not offer a saving of 0 minutes', () => {
  expect(show({ ...unhealthy, minutesCouldSave: 0 })).not.toMatch(/\b0 min/);
});

test('shows only the three fixes that save the most, in order', () => {
  show(unhealthy);
  const titles = itemsOf('Fix these first').map((item) => within(item).getByRole('heading').textContent);
  expect(titles).toEqual(unhealthy.fixes.slice(0, 3).map((fix) => fix.title));
});

test('every fix has its advice, its saving and links to at most three real builds', () => {
  show(unhealthy);
  itemsOf('Fix these first').forEach((item, i) => {
    const { advice, minutesSaved, evidence } = unhealthy.fixes[i];
    expect(item.textContent).toContain(advice);
    expect(item.textContent).toContain(formatMinutes(minutesSaved));
    const links = within(item).getAllByRole('link').map((link) => link.href);
    expect(links).toEqual(evidence.slice(0, 3).map((build) => build.url));
  });
});

test('with too few builds there is no score, but the findings stay', () => {
  const text = show(notEnoughData);
  expect(text).toMatch(/not enough data/i);
  expect(text).not.toMatch(/of 100|null/);
  expect(listNamed('How the score was calculated')).toBe(null);
  expect(itemsOf('Fix these first')).toHaveLength(1);
});

test('a project without problems has nothing to fix', () => {
  const text = show(healthy);
  expect(text).toContain('100 of 100');
  expect(text).toMatch(/nothing to fix/i);
  expect(listNamed('Fix these first')).toBe(null);
});
