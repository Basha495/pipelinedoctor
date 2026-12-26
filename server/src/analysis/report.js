import { countFailedJobs, rankFixes } from './fixes.js';
import { findFlakyRuns } from './flakyService.js';
import { isBuildEvent, isFinished, sum } from './rules.js';
import { calculateScore } from './score.js';
import { findSlowSetup } from './slowSetup.js';
import { buildTimeline } from './timeline.js';
import { findUnneededBuilds } from './unneededBuilds.js';
import { summarizeWorkflows } from './workflowStats.js';

const runIdsOf = (items) => new Set(items.map((item) => item.runId));

// Puts all the analysis together. It uses only its input: no database and no network.
export function buildReport({ attempts, jobs, failedJobs, project, uncheckedRunIds }) {
  const builds = attempts.filter((attempt) => isBuildEvent(attempt.event));
  const finished = builds.filter(isFinished);
  const finishedRuns = runIdsOf(finished).size;

  // A run whose earlier attempts we don't have could be flaky or not, so it is left out here.
  const unchecked = new Set(uncheckedRunIds);
  const checked = finished.filter((attempt) => !unchecked.has(attempt.runId));
  const checkedRuns = runIdsOf(checked).size;

  const flaky = findFlakyRuns(checked);
  const failedJobCounts = countFailedJobs({ flakyRuns: flaky.runs, failedJobs });
  const unneeded = findUnneeded({ builds, project, flakyRuns: flaky.runs });
  const setup = findSlowSetup(jobs);

  const allMinutes = sum(finished.map((attempt) => attempt.durationMinutes));
  const result = calculateScore({
    finishedRuns,
    flakyShare: checkedRuns === 0 ? 0 : flaky.runs.length / checkedRuns,
    unneededPercent: allMinutes === 0 ? 0 : (unneeded.totalWastedMinutes / allMinutes) * 100,
    setupShare: setup.setupShare,
  });

  const fixes = rankFixes({
    flaky: { runs: flaky.runs, failedJobs: failedJobCounts },
    unneeded,
    setup,
    attempts: finished,
  });

  return {
    outcome: findOutcome(attempts, result.score),
    ...result,
    minutesWasted: flaky.totalWastedMinutes + unneeded.totalWastedMinutes,
    minutesCouldSave: sum(fixes.filter((fix) => fix.type === 'setup').map((fix) => fix.minutesSaved)),
    coverage: {
      ...findDates(finished),
      finishedRuns,
      uncheckedRuns: finishedRuns - checkedRuns,
      sampledRuns: runIdsOf(jobs).size,
    },
    fixes,
    flaky: { ...flaky, failedJobs: failedJobCounts },
    unneeded,
    setup: { flagged: setup.flagged, slowestSteps: setup.slowestSteps },
    workflows: summarizeWorkflows(finished),
    timeline: buildTimeline({ attempts: finished, flakyRuns: flaky.runs, unneededRuns: unneeded.runs }),
  };
}

function findOutcome(attempts, score) {
  if (attempts.length === 0) return 'no_actions';
  return score === null ? 'not_enough_data' : 'scored';
}

function findUnneeded({ builds, project, flakyRuns }) {
  // A newer run may still be going, but a skipped one didn't replace anything.
  const attempts = builds.filter((attempt) => attempt.status !== 'completed' || isFinished(attempt));
  const { runs } = findUnneededBuilds({
    attempts,
    projectKey: project.key,
    defaultBranch: project.defaultBranch,
  });
  // A run with both problems counts only as flaky, so its minutes are never counted twice.
  const flakyIds = runIdsOf(flakyRuns);
  const kept = runs.filter((run) => !flakyIds.has(run.runId));
  return { runs: kept, totalWastedMinutes: sum(kept.map((run) => run.wastedMinutes)) };
}

function findDates(attempts) {
  const dates = attempts.map((attempt) => attempt.runCreatedAt).sort((a, b) => a - b);
  return { from: dates[0] ?? null, to: dates.at(-1) ?? null };
}
