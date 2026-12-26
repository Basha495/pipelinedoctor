// The basic rules shared by the analysis files: what counts, and what a setup step is.

const BUILD_EVENTS = new Set(['push', 'pull_request', 'merge_group', 'schedule', 'workflow_dispatch']);
const RESULTS = new Set(['success', 'failure', 'timed_out', 'cancelled']);

export const MAX_MINUTES = 360;

export const isBuildEvent = (event) => BUILD_EVENTS.has(event);

// Finished with a real result, in a time that is possible.
export function isFinished({ conclusion, durationMinutes }) {
  return RESULTS.has(conclusion) && durationMinutes > 0 && durationMinutes <= MAX_MINUTES;
}

export function isSetupStep(name) {
  // GitHub adds "Set up job" and "Post ..." itself, so nobody can speed them up.
  if (/^(set up job$|post )/i.test(name)) return false;
  return /\b(install|setup|set up|npm ci)\b/i.test(name);
}

export function median(numbers) {
  const sorted = numbers.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);
