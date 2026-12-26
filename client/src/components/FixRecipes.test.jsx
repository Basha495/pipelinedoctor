import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import healthy from '../fixtures/healthy.json';
import unhealthy from '../fixtures/unhealthy.json';
import FixRecipes from './FixRecipes.jsx';

test('shows one recipe for each kind of problem, with its workflows', () => {
  render(<FixRecipes fixes={unhealthy.fixes} />);
  const kinds = new Set(unhealthy.fixes.map((fix) => fix.type));
  expect(screen.getAllByRole('button', { name: /^copy/i })).toHaveLength(kinds.size);
  expect(screen.getByRole('region').textContent).toContain('CI, End-to-end');
});

test('copies the snippet and says so', async () => {
  const writeText = vi.fn(async () => {});
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  render(<FixRecipes fixes={[{ type: 'unneeded', workflowName: 'CI' }]} />);
  fireEvent.click(screen.getByRole('button', { name: 'Copy: Cancel outdated builds' }));
  expect(await screen.findByText('Copied')).toBeTruthy();
  expect(writeText.mock.calls[0][0]).toContain('cancel-in-progress: true');
});

test('says so when the browser cannot copy', async () => {
  vi.stubGlobal('navigator', {});
  render(<FixRecipes fixes={[{ type: 'setup', workflowName: 'CI' }]} />);
  fireEvent.click(screen.getByRole('button', { name: /^copy/i }));
  expect(await screen.findByText(/could not copy/i)).toBeTruthy();
});

test('is not shown when there is nothing to fix', () => {
  const { container } = render(<FixRecipes fixes={healthy.fixes} />);
  expect(container.textContent).toBe('');
});
