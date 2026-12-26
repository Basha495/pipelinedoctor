import { median, sum } from './rules.js';

const FAILED = new Set(['failure', 'timed_out']);

// One line for each workflow: how often it passed and how long it took. `attempts` are finished.
// Grouped by ID, because two workflows can have the same name. The most time in total comes first.
export function summarizeWorkflows(attempts) {
  const groups = Map.groupBy(attempts, (attempt) => attempt.workflowId);
  return [...groups.values()].map(summarize).sort((a, b) => b.totalMinutes - a.totalMinutes);
}

function summarize(attempts) {
  const newest = newestAttempts(attempts);
  const passed = newest.filter((attempt) => attempt.conclusion === 'success');
  const failed = newest.filter((attempt) => FAILED.has(attempt.conclusion));
  const decided = passed.length + failed.length; // a cancelled run neither passed nor failed
  const minutes = passed.map((attempt) => attempt.durationMinutes); // a failed build stops early, so it says little
  return {
    workflowId: attempts[0].workflowId,
    workflowName: attempts[0].workflowName,
    runs: newest.length,
    successRate: decided === 0 ? null : passed.length / decided,
    medianMinutes: minutes.length === 0 ? null : median(minutes),
    longestMinutes: minutes.length === 0 ? null : Math.max(...minutes),
    totalMinutes: sum(attempts.map((attempt) => attempt.durationMinutes)),
  };
}

// The last attempt of each run decides if the run passed.
function newestAttempts(attempts) {
  const byRun = new Map();
  for (const attempt of attempts) {
    const known = byRun.get(attempt.runId);
    if (!known || attempt.attempt > known.attempt) byRun.set(attempt.runId, attempt);
  }
  return [...byRun.values()];
}
