import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import WorkflowTable from './WorkflowTable.jsx';

const workflows = [
  { workflowId: 1, workflowName: 'CI', runs: 40, successRate: 0.9, medianMinutes: 12, longestMinutes: 30, totalMinutes: 500 },
  { workflowId: 2, workflowName: 'Docs', runs: 60, successRate: 1, medianMinutes: 1, longestMinutes: 2, totalMinutes: 60 },
  { workflowId: 3, workflowName: 'Nightly', runs: 2, successRate: null, medianMinutes: null, longestMinutes: null, totalMinutes: 8 },
];
const names = () => screen.getAllByRole('rowheader').map((cell) => cell.textContent);
const sortBy = (name) => fireEvent.click(screen.getByRole('button', { name }));

test('starts with the workflow that used the most time', () => {
  render(<WorkflowTable workflows={workflows} />);
  expect(names()).toEqual(['CI', 'Docs', 'Nightly']);
  expect(screen.getByRole('columnheader', { name: 'Total time' }).getAttribute('aria-sort')).toBe('descending');
  expect(screen.getByRole('table').textContent).toContain('90%');
});

test('a click on a column sorts by it, a second click turns it around, and unknown values stay last', () => {
  render(<WorkflowTable workflows={workflows} />);
  sortBy('Passed');
  expect(names()).toEqual(['Docs', 'CI', 'Nightly']);
  sortBy('Passed');
  expect(names()).toEqual(['CI', 'Docs', 'Nightly']);
  expect(screen.getByRole('columnheader', { name: 'Passed' }).getAttribute('aria-sort')).toBe('ascending');
});

test('the filter finds workflows by a part of their name', () => {
  render(<WorkflowTable workflows={workflows} />);
  const filter = screen.getByLabelText('Find a workflow');
  fireEvent.change(filter, { target: { value: 'doc' } });
  expect(names()).toEqual(['Docs']);
  fireEvent.change(filter, { target: { value: 'zzz' } });
  expect(screen.getByText('No workflow has this name.')).toBeTruthy();
});

test('an older saved scan without workflows shows nothing', () => {
  const { container } = render(<WorkflowTable />);
  expect(container.textContent).toBe('');
});
