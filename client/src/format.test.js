import { expect, test } from 'vitest';
import { formatDate, formatMinutes } from './format.js';

test('minutes are short and easy to read', () => {
  const examples = [
    [0, '0 min'], [0.04, '0 min'], [1.18, '1.2 min'], [3, '3 min'], [9.96, '10 min'],
    [42.4, '42 min'], [59.6, '1 h'], [120, '2 h'], [125.2, '2 h 5 min'],
  ];
  for (const [minutes, text] of examples) expect(formatMinutes(minutes)).toBe(text);
});

test('dates are shown in the time zone of the reader', () => {
  const localTime = new Date(2026, 11, 5, 9, 5);
  expect(formatDate(localTime)).toBe('5 Dec 2026, 09:05');
  expect(formatDate(localTime.toISOString())).toBe('5 Dec 2026, 09:05');
});
