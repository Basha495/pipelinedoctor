import { findFlakyRuns } from '../analysis/flakyService.js';
import { isBuildEvent, isFinished, median } from '../analysis/rules.js';
import { toAttempt, toJob } from '../github/normalize.js';

const REQUESTS_AT_ONCE = 5;
const MIN_WORKFLOW_MINUTES = 1;

// The most requests each part of a scan may use. Without a token GitHub allows only 60 an hour.
const LIMITS_WITH_TOKEN = { earlierAttempts: 30, sampledRuns: 20, failedAttempts: 10 };
const LIMITS_WITHOUT_TOKEN = { earlierAttempts: 10, sampledRuns: 10, failedAttempts: 0 };
const limitsFor = (hasToken) => (hasToken ? LIMITS_WITH_TOKEN : LIMITS_WITHOUT_TOKEN);

// The most requests a whole scan can need: one for the list of runs, one for each earlier attempt,
// and two for each list of jobs, because GitHub can fail on a long list and then we ask for a shorter one.
export function requestsNeeded(hasToken) {
  const { earlierAttempts, sampledRuns, failedAttempts } = limitsFor(hasToken);
  return 1 + earlierAttempts + 2 * (sampledRuns + failedAttempts);
}

// Reads what the analysis needs from GitHub, without going over the limits.
// `findStored(runIds)` gives the finished attempts we already have, so they aren't read again.
export async function collectBuilds({ github, project, findStored, onStage = () => {} }) {
  const [owner, name] = project.fullName.split('/');
  const limits = limitsFor(github.hasToken);

  await onStage('Reading the latest runs');
  const latest = (await github.listRuns(owner, name))
    .map((raw) => toAttempt(raw, project.key))
    .sort((a, b) => b.runCreatedAt - a.runCreatedAt); // newest first
  // Bots can start many runs. They stay in the list, but no requests are spent on them.
  const builds = latest.filter((run) => isBuildEvent(run.event));

  await onStage('Checking re-runs');
  const reruns = builds.filter((run) => run.attempt > 1);
  const stored = await findStored(reruns.map((run) => run.runId));
  const plan = planEarlierAttempts(reruns, stored, limits.earlierAttempts);
  const fetched = await mapLimit(plan.toFetch, REQUESTS_AT_ONCE, async ({ runId, attempt }) => {
    const raw = await github.getAttempt(owner, name, runId, attempt);
    return { runId, attempt: raw && toAttempt(raw, project.key) };
  });
  // A build can be deleted while we read. Then its run can't be checked, like one that didn't fit.
  const deleted = new Set(fetched.filter(({ attempt }) => !attempt).map(({ runId }) => runId));
  const earlier = [...plan.known, ...fetched.map(({ attempt }) => attempt)]
    .filter((attempt) => attempt && !deleted.has(attempt.runId));

  await onStage('Reading job times');
  const readJobs = async (attempt) => {
    const rawJobs = await github.listJobs(owner, name, attempt.runId, attempt.attempt);
    return rawJobs.map((raw) => toJob(raw, attempt));
  };
  const sample = pickSample(builds, limits.sampledRuns);
  const failed = pickFailedAttempts([...builds, ...earlier], limits.failedAttempts);
  const jobs = await mapLimit(sample, REQUESTS_AT_ONCE, readJobs);
  const failedJobs = await mapLimit(failed, REQUESTS_AT_ONCE, readJobs);

  return {
    attempts: [...latest, ...earlier],
    jobs: jobs.flat(),
    failedJobs: failedJobs.flat(),
    uncheckedRunIds: [...plan.uncheckedRunIds, ...deleted],
  };
}

// GitHub's list has only the newest attempt of each run. This decides which earlier ones to read.
// With half of its attempts a run could look healthy when it isn't, so it is all or nothing.
function planEarlierAttempts(reruns, stored, limit) {
  // Runs that ended in success go first, because those are the likely flaky ones.
  const passed = reruns.filter((run) => run.conclusion === 'success');
  const others = reruns.filter((run) => run.conclusion !== 'success');

  const known = [];
  const toFetch = [];
  const uncheckedRunIds = [];
  for (const run of [...passed, ...others]) {
    const have = stored.filter((attempt) => attempt.runId === run.runId && attempt.attempt < run.attempt);
    const haveNumbers = have.map((attempt) => attempt.attempt);
    const allNumbers = Array.from({ length: run.attempt - 1 }, (_, i) => i + 1);
    const missing = allNumbers.filter((number) => !haveNumbers.includes(number));

    if (toFetch.length + missing.length > limit) {
      uncheckedRunIds.push(run.runId);
    } else {
      known.push(...have);
      toFetch.push(...missing.map((attempt) => ({ runId: run.runId, attempt })));
    }
  }
  return { known, toFetch, uncheckedRunIds };
}

// The newest successful runs. Workflows that usually take under a minute are left out:
// they can't have a slow step, and would use up the sample.
function pickSample(builds, limit) {
  const successful = builds.filter((run) => isFinished(run) && run.conclusion === 'success');
  const runsByWorkflow = Map.groupBy(successful, (run) => run.workflowId);
  const usualMinutes = (workflowId) =>
    median(runsByWorkflow.get(workflowId).map((run) => run.durationMinutes));
  return successful
    .filter((run) => usualMinutes(run.workflowId) >= MIN_WORKFLOW_MINUTES)
    .slice(0, limit);
}

// The failed attempts of likely flaky runs. Their jobs show which job failed.
function pickFailedAttempts(attempts, limit) {
  const flaky = findFlakyRuns(attempts.filter(isFinished));
  const failedNumbers = new Map(flaky.runs.map((run) => [run.runId, run.failedAttempts]));
  return attempts
    .filter((attempt) => failedNumbers.get(attempt.runId)?.includes(attempt.attempt))
    .slice(0, limit);
}

// Runs `fn` on every item, at most `limit` at a time, and returns the results in order.
export async function mapLimit(items, limit, fn) {
  const results = [];
  let next = 0;

  // Each worker takes the next item as soon as it has finished one.
  async function work() {
    while (next < items.length) {
      const index = next;
      next += 1;
      try {
        results[index] = await fn(items[index]);
      } catch (error) {
        next = items.length; // the other workers stop too, instead of wasting requests
        throw error;
      }
    }
  }
  await Promise.all(Array.from({ length: limit }, work));
  return results;
}
