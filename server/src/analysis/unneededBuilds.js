import { isFinished, sum } from './rules.js';

const EVENTS = new Set(['push', 'pull_request']);
const MIN_MINUTES = 1;

// Finds runs that kept going after a newer commit had already started a run that replaced them.
export function findUnneededBuilds({ attempts, projectKey, defaultBranch }) {
  // On the project's own default branch every commit is worth building.
  // A fork's branch with the same name still counts.
  const isDefaultBranch = (run) => run.headRepo === projectKey && run.headBranch === defaultBranch;

  // Only first attempts: a re-run days later says nothing about when the build first ended.
  // A cancelled run was stopped already, usually because the project cancels outdated builds itself.
  const olderRuns = attempts.filter((run) =>
    run.attempt === 1 && isFinished(run) && run.conclusion !== 'cancelled'
    && EVENTS.has(run.event) && run.headRepo !== null && !isDefaultBranch(run));

  const runs = [];
  for (const older of olderRuns) {
    const newerRuns = attempts.filter((run) => replaces(run, older));
    if (newerRuns.length === 0) continue;

    const earliest = newerRuns.reduce((a, b) => (b.runCreatedAt < a.runCreatedAt ? b : a));
    const wastedMinutes = (older.endedAt - earliest.runCreatedAt) / 60_000;
    if (wastedMinutes < MIN_MINUTES) continue;

    runs.push({
      runId: older.runId,
      newerRunId: earliest.runId,
      workflowId: older.workflowId,
      workflowName: older.workflowName,
      url: older.url,
      wastedMinutes,
    });
  }
  return { runs, totalWastedMinutes: sum(runs.map((run) => run.wastedMinutes)) };
}

function replaces(newer, older) {
  return newer.runCreatedAt > older.runCreatedAt
    && newer.workflowId === older.workflowId
    && newer.event === older.event
    && newer.headBranch === older.headBranch
    && newer.headRepo === older.headRepo // forks can use the same branch name
    && newer.commitSha !== older.commitSha;
}
