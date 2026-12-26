import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import ProblemExplorer from './ProblemExplorer.jsx';

test('choosing a problem explains it, with the numbers of the sample', () => {
  render(<ProblemExplorer />);
  const panel = () => screen.getByTestId('problem-panel').textContent;
  expect(panel()).toContain('same commit');
  expect(panel()).toContain('1 h 32 min');
  fireEvent.click(screen.getByRole('button', { name: /outdated builds/i }));
  expect(screen.getByRole('button', { name: /outdated builds/i }).getAttribute('aria-pressed')).toBe('true');
  expect(panel()).toContain('newer commit');
  expect(panel()).toContain('1 h 18 min');
});
