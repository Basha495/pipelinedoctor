import { cleanup, configure } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// A busy computer can need more than the usual second to show a page.
configure({ asyncUtilTimeout: 5000 });

// The chart asks the browser for its size. The test browser has no layout, so this never answers.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
