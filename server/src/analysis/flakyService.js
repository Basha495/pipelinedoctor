// A run is "flaky" when a failed attempt came before the last successful one:
// the failure was most likely random, and the time it took was wasted.

const FAILED = new Set(['failure', 'timed_out']);

export function findFlakyRuns(attempts) {
  // Group by runId, so the attempts of one run are handled apart.
  const byRun = new Map();
  for (const entry of attempts) {
    if (!byRun.has(entry.runId)) {
      byRun.set(entry.runId, []);
    }
    byRun.get(entry.runId).push(entry);
  }

  const runs = [];
  let totalWastedMinutes = 0;

  for (const [runId, group] of byRun) {
    const ordered = [...group].sort((a, b) => a.attempt - b.attempt);
    // The last success decides which failures count; a run with none is not flaky.
    const lastSuccess = ordered.findLast((entry) => entry.conclusion === 'success');
    if (!lastSuccess) {
      continue;
    }

    const failed = ordered.filter(
      (entry) => entry.attempt < lastSuccess.attempt && FAILED.has(entry.conclusion),
    );
    if (failed.length === 0) {
      continue;
    }

    const wastedMinutes = failed.reduce((sum, entry) => sum + (entry.durationMinutes ?? 0), 0);
    runs.push({
      runId,
      commitSha: lastSuccess.commitSha,
      failedAttempts: failed.map((entry) => entry.attempt),
      wastedMinutes,
    });
    totalWastedMinutes += wastedMinutes;
  }

  return { runs, totalWastedMinutes };
}
