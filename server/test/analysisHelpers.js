// Shared builders for the analysis tests.

// A time on 20 Dec 2026, such as at('10:04') or at('10:04:30').
export const at = (time) => new Date(`2026-12-20T${time.length === 5 ? `${time}:00` : time}Z`);

// One finished attempt from 10:00 to 10:12. Pass only what matters for the test.
export function makeAttempt(changes = {}) {
  const attempt = {
    projectKey: 'vitejs/vite',
    runId: 1,
    attempt: 1,
    workflowId: 3,
    workflowName: 'CI',
    event: 'push',
    headBranch: 'fix-bug',
    headRepo: 'vitejs/vite',
    commitSha: `commit-${changes.runId ?? 1}`,
    status: 'completed',
    conclusion: 'success',
    runCreatedAt: at('10:00'),
    startedAt: at('10:00'),
    endedAt: at('10:12'),
    ...changes,
  };
  const minutes = attempt.endedAt === null ? null : (attempt.endedAt - attempt.startedAt) / 60_000;
  return {
    durationMinutes: minutes,
    url: `https://github.com/vitejs/vite/actions/runs/${attempt.runId}`,
    ...attempt,
  };
}

export function makeJob(changes = {}) {
  const runId = changes.runId ?? 1;
  return {
    runId,
    workflowId: 3,
    workflowName: 'CI',
    attempt: 1,
    name: 'test',
    url: `https://github.com/vitejs/vite/actions/runs/${runId}/job/9`,
    conclusion: 'success',
    seconds: 300,
    steps: [],
    ...changes,
  };
}
