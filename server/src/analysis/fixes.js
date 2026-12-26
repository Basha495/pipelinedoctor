import { sum } from './rules.js';

const FAILED = new Set(['failure', 'timed_out']);

// Splits items into one list per workflow. By ID, because two workflows can have the same name.
const byWorkflow = (items) => [...Map.groupBy(items, (item) => item.workflowId).values()];

// Many projects end with a job that only says whether all the others passed. It fails too, but it
// isn't the cause: it started after another job of the same attempt had already failed.
const startedAfterFailure = (job, failedJobs) => failedJobs.some((other) =>
  other.runId === job.runId && other.attempt === job.attempt
  && other.endedAt && other.endedAt <= job.startedAt && other.startedAt < job.startedAt);

// Counts which jobs failed in the wasted attempts of flaky runs, most often first.
export function countFailedJobs({ flakyRuns, failedJobs }) {
  const wastedAttempts = new Map(flakyRuns.map((run) => [run.runId, run.failedAttempts]));
  const failed = failedJobs.filter((job) =>
    FAILED.has(job.conclusion) && wastedAttempts.get(job.runId)?.includes(job.attempt));
  const causes = failed.filter((job) => !startedAfterFailure(job, failed));

  const groups = Map.groupBy(causes, (job) => JSON.stringify([job.workflowId, job.name]));
  return [...groups.values()]
    .map((jobs) => ({
      workflowId: jobs[0].workflowId,
      workflowName: jobs[0].workflowName,
      jobName: jobs[0].name,
      count: jobs.length,
      url: jobs[0].url,
    }))
    .sort((a, b) => b.count - a.count);
}

// One fix per problem and workflow, with the biggest saving first.
export function rankFixes({ flaky, unneeded, setup, attempts }) {
  return [...flakyFixes(flaky, attempts), ...unneededFixes(unneeded), ...setupFixes(setup, attempts)]
    .sort((a, b) => b.minutesSaved - a.minutesSaved);
}

// Turns runs with wasted minutes into links, with the most wasteful first.
const toEvidence = (runs) => runs
  .map(({ runId, url, wastedMinutes }) => ({ runId, url, minutes: wastedMinutes }))
  .sort((a, b) => b.minutes - a.minutes);

function flakyFixes({ runs, failedJobs }, attempts) {
  const attemptByRun = new Map(attempts.map((attempt) => [attempt.runId, attempt]));
  const described = runs.map((run) => {
    const { workflowId, workflowName, url } = attemptByRun.get(run.runId);
    // The address of a run opens its newest attempt, and that one passed. So link to the one that failed.
    return { ...run, workflowId, workflowName, url: `${url}/attempts/${run.failedAttempts[0]}` };
  });
  return byWorkflow(described).map((group) => {
    const { workflowId, workflowName } = group[0];
    const worstJob = failedJobs.find((job) => job.workflowId === workflowId);
    const count = group.length === 1 ? '1 run' : `${group.length} runs`;
    return {
      type: 'flaky',
      workflowName,
      title: worstJob
        ? `Fix the likely random failures of "${worstJob.jobName}" in ${workflowName}`
        : `Fix the likely random failures in ${workflowName}`,
      advice: `${count} failed and then passed on a re-run of the same commit, so the code was likely not the cause. `
        + 'Look for tests that depend on timing, order or the network.',
      minutesSaved: sum(group.map((run) => run.wastedMinutes)),
      evidence: toEvidence(group),
    };
  });
}

function unneededFixes({ runs }) {
  return byWorkflow(runs).map((group) => {
    const { workflowName } = group[0];
    return {
      type: 'unneeded',
      workflowName,
      title: `Cancel outdated runs of ${workflowName}`,
      advice: 'These runs kept going after a newer commit replaced them. '
        + 'Add a "concurrency" group with "cancel-in-progress: true" to the workflow file.',
      minutesSaved: sum(group.map((run) => run.wastedMinutes)),
      evidence: toEvidence(group),
    };
  });
}

function setupFixes({ flagged, savings }, attempts) {
  return savings.map(({ workflowId, workflowName, secondsPerRun }) => {
    const steps = flagged.filter((step) => step.workflowId === workflowId); // slowest first
    const seenRuns = new Set();
    const evidence = steps.filter((step) => {
      if (seenRuns.has(step.runId)) return false;
      seenRuns.add(step.runId);
      return true;
    });
    const names = [...new Set(steps.map((step) => step.stepName))]; // several jobs can have the same step
    const runIds = new Set(
      attempts.filter((attempt) => attempt.workflowId === workflowId).map((attempt) => attempt.runId),
    );
    return {
      type: 'setup',
      workflowName,
      title: names.length === 1
        ? `Speed up the "${names[0]}" step in ${workflowName}`
        : `Speed up ${names.length} setup steps in ${workflowName}, starting with "${names[0]}"`,
      advice: 'Setup like this likely only prepares the job, and takes a large part of it. If it downloads or builds '
        + 'the same things every time, cache them between runs. The estimate assumes that caching saves half of the setup time.',
      minutesSaved: (secondsPerRun / 60) * runIds.size,
      evidence: evidence.map((step) => ({ runId: step.runId, url: step.url, minutes: step.exampleSeconds / 60 })),
    };
  });
}
