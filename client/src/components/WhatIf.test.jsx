import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import healthy from '../fixtures/healthy.json';
import notEnoughData from '../fixtures/notEnoughData.json';
import unhealthy from '../fixtures/unhealthy.json';
import WhatIf from './WhatIf.jsx';

const result = () => screen.getByRole('status').textContent;
const tick = (name) => fireEvent.click(screen.getByRole('checkbox', { name }));

test('starts with the real score', () => {
  render(<WhatIf report={unhealthy} />);
  expect(result()).toContain('41 of 100');
  expect(result()).toContain('Unhealthy');
});

test('ticking a problem gives its points and minutes back, and unticking takes them away', () => {
  render(<WhatIf report={unhealthy} />);
  tick(/random failures/i);
  expect(result()).toContain('71 of 100');
  expect(result()).toContain('Needs attention');
  expect(result()).toMatch(/about 2 h 55 min/);
  tick(/slow setup/i);
  expect(result()).toContain('96 of 100');
  expect(result()).toContain('Healthy');
  tick(/random failures/i);
  expect(result()).toContain('66 of 100');
});

test('is not shown without a score or without problems', () => {
  const { container, rerender } = render(<WhatIf report={notEnoughData} />);
  expect(container.textContent).toBe('');
  rerender(<WhatIf report={healthy} />);
  expect(container.textContent).toBe('');
});
