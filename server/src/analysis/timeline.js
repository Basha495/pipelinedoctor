const RESULTS = { success: 'passed', failure: 'failed', timed_out: 'failed', cancelled: 'cancelled' };

// Every finished attempt with its time and result, oldest first, so that the page can draw it.
export function buildTimeline({ attempts, flakyRuns, unneededRuns }) {
  const wastedAttempts = new Map(flakyRuns.map((run) => [run.runId, run.failedAttempts]));
  const outdated = new Set(unneededRuns.map((run) => run.runId));

  function resultOf({ runId, attempt, conclusion }) {
    if (wastedAttempts.get(runId)?.includes(attempt)) return 'flaky';
    if (outdated.has(runId)) return 'outdated';
    return RESULTS[conclusion];
  }

  return attempts
    .map((item) => ({
      runId: item.runId,
      attempt: item.attempt,
      workflowId: item.workflowId,
      workflowName: item.workflowName,
      startedAt: item.startedAt,
      minutes: item.durationMinutes,
      result: resultOf(item),
      url: `${item.url}/attempts/${item.attempt}`,
    }))
    .sort((a, b) => a.startedAt - b.startedAt);
}
