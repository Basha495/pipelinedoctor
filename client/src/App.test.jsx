import { fireEvent, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { ok, openApp } from './testHelpers.jsx';

test('the product name leads back to the start page', async () => {
  openApp('/', { 'GET /api/projects': ok({ projects: [] }) });
  expect(screen.getByRole('link', { name: 'PipelineDoctor' }).getAttribute('href')).toBe('/');
  await screen.findByText(/no projects yet/i);
});

test('an unknown address says so', () => {
  openApp('/nothing-here', {});
  expect(screen.getByRole('heading', { name: 'Page not found' })).toBeTruthy();
});

test('a menu link to a part of the start page scrolls there, also from another page', async () => {
  const scrolledTo = [];
  Element.prototype.scrollIntoView = vi.fn(function scroll() { scrolledTo.push(this.id); });
  openApp('/nothing-here', { 'GET /api/projects': ok({ projects: [] }) });
  fireEvent.click(screen.getByRole('link', { name: 'How it works' }));
  await screen.findByText(/no projects yet/i);
  fireEvent.click(screen.getByRole('link', { name: /scan a project/i }));
  expect(scrolledTo).toEqual(['how-it-works', 'scan']);
  delete Element.prototype.scrollIntoView;
});

test('ticking a problem in the sample preview changes its score', async () => {
  openApp('/', { 'GET /api/projects': ok({ projects: [] }) });
  await screen.findByText(/no projects yet/i);
  const preview = screen.getByRole('complementary', { name: /sample report preview/i });
  expect(preview.textContent).toContain('87/100');
  fireEvent.click(screen.getByRole('checkbox', { name: /outdated builds/i }));
  expect(preview.textContent).toContain('94/100');
});
