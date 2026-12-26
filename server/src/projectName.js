import { AppError } from './errors.js';

const MAX_LENGTH = 100;

// Turns "owner/name", or a pasted GitHub link, into its two parts.
export function parseProjectName(text) {
  if (typeof text === 'string') {
    const project = text
      .trim()
      .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
      .replace(/\/$/, '')
      .replace(/\.git$/, '');
    const parts = project.match(/^([\w-]+)\/([\w.-]+)$/);
    if (parts) {
      const [, owner, name] = parts;
      const isPath = name === '.' || name === '..';
      if (!isPath && owner.length <= MAX_LENGTH && name.length <= MAX_LENGTH) return { owner, name };
    }
  }
  throw new AppError(400, 'BAD_PROJECT_NAME', 'Enter a project as owner/name, for example vitejs/vite.');
}
