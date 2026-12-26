import { isSetupStep, median, sum } from './rules.js';

const MIN_SECONDS = 60;
const MIN_SHARE_OF_JOB = 0.2;
const SAVED_BY_CACHING = 0.5; // an assumption, and the report says so

// The same step gets the same key in every run, so its times can be compared.
// It uses the workflow's ID, because two workflows can have the same name.
const stepKey = (workflowId, jobName, stepName) => JSON.stringify([workflowId, jobName, stepName]);

// Looks at jobs of successful runs and finds install and setup steps that take too long.
export function findSlowSetup(allJobs) {
  const jobs = allJobs.filter((job) => job.seconds > 0);
  const allSteps = jobs.flatMap((job) => job.steps.map((step) => ({ job, step })));
  const groups = Map.groupBy(allSteps, ({ job, step }) => stepKey(job.workflowId, job.name, step.name));

  const slowestFirst = [...groups.values()]
    .map(describeStep)
    .sort((a, b) => b.medianSeconds - a.medianSeconds);
  const flagged = slowestFirst.filter((step) =>
    isSetupStep(step.stepName) && step.medianSeconds >= MIN_SECONDS && step.shareOfJob >= MIN_SHARE_OF_JOB);

  const flaggedKeys = new Set(flagged.map((step) => stepKey(step.workflowId, step.jobName, step.stepName)));
  const flaggedSeconds = (job) => sum(job.steps
    .filter((step) => flaggedKeys.has(stepKey(job.workflowId, job.name, step.name)))
    .map((step) => step.seconds));

  const jobSeconds = sum(jobs.map((job) => job.seconds));
  return {
    flagged,
    setupShare: jobSeconds === 0 ? 0 : sum(jobs.map(flaggedSeconds)) / jobSeconds,
    slowestSteps: slowestFirst.slice(0, 3),
    savings: findSavings(jobs, flaggedSeconds),
  };
}

// Describes one step, using every run it was seen in.
function describeStep(entries) {
  const medianSeconds = median(entries.map(({ step }) => step.seconds));
  // One real run to link to. It is the middle one, so it shows what usually happens.
  const byTime = entries.toSorted((a, b) => a.step.seconds - b.step.seconds);
  const { job, step } = byTime[Math.floor(byTime.length / 2)];
  return {
    workflowId: job.workflowId,
    workflowName: job.workflowName,
    jobName: job.name,
    stepName: step.name,
    medianSeconds,
    shareOfJob: medianSeconds / median(entries.map((entry) => entry.job.seconds)),
    runId: job.runId,
    exampleSeconds: step.seconds,
    url: job.url,
  };
}

// How many seconds caching would likely save in an average run of each workflow.
function findSavings(jobs, flaggedSeconds) {
  const workflows = [...Map.groupBy(jobs, (job) => job.workflowId).values()];
  return workflows
    .map((workflowJobs) => {
      const { workflowId, workflowName } = workflowJobs[0];
      const runs = [...Map.groupBy(workflowJobs, (job) => job.runId).values()];
      // Jobs run side by side, so only the one with the most setup time holds up the run.
      const longestPerRun = runs.map((runJobs) => Math.max(...runJobs.map(flaggedSeconds)));
      const average = sum(longestPerRun) / runs.length;
      return { workflowId, workflowName, secondsPerRun: average * SAVED_BY_CACHING };
    })
    .filter((saving) => saving.secondsPerRun > 0);
}
