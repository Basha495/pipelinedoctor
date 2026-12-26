// Shared builders for tests that need a pretend GitHub. The objects look like GitHub's own JSON.

const HOUR = 3_600_000;

// One run. Run 1 is the newest, and every next ID was created an hour earlier.
export function rawRun({ id, minutes = 12, ...changes }) {
  const created = Date.UTC(2026, 11, 20, 12) - id * HOUR;
  return {
    id,
    run_attempt: 1,
    workflow_id: 3,
    name: 'CI',
    event: 'push',
    head_branch: `branch-${id}`, // separate branches, so no run replaces another
    head_repository: { full_name: 'vitejs/vite' },
    head_sha: `commit-${id}`,
    status: 'completed',
    conclusion: 'success',
    created_at: new Date(created).toISOString(),
    run_started_at: new Date(created).toISOString(),
    updated_at: new Date(created + minutes * 60_000).toISOString(),
    html_url: `https://github.com/vitejs/vite/actions/runs/${id}`,
    ...changes,
  };
}

export const rawRuns = (count, changes, firstId = 1) =>
  Array.from({ length: count }, (_, i) => rawRun({ id: firstId + i, ...changes }));

export function rawJob(changes) {
  return {
    name: 'test',
    html_url: 'https://github.com/vitejs/vite/actions/runs/1/job/9',
    conclusion: 'success',
    started_at: '2026-12-20T10:00:00Z',
    completed_at: '2026-12-20T10:10:00Z',
    steps: [],
    ...changes,
  };
}

// A pretend GitHub client that answers from `runs` and remembers every request.
// Earlier attempts always failed, so a re-run that ended in success is flaky.
// Use `replies` to change what one of the methods answers.
export function fakeGitHub({ runs = [], hasToken = false, remaining = 5000, replies = {} } = {}) {
  const calls = [];
  const answers = {
    getProject: (owner, name) => {
      const fullName = `${owner}/${name}`.toLowerCase();
      return { full_name: fullName, default_branch: 'main', html_url: `https://github.com/${fullName}` };
    },
    listRuns: () => runs,
    getAttempt: (owner, name, runId, n) =>
      ({ ...runs.find((run) => run.id === runId), run_attempt: n, conclusion: 'failure' }),
    listJobs: () => [rawJob()],
    ...replies,
  };
  const request = (method) => async (owner, name, ...rest) => {
    calls.push([method, ...rest]);
    return answers[method](owner, name, ...rest);
  };
  return {
    calls,
    callsTo: (method) => calls.filter(([called]) => called === method).map(([, ...rest]) => rest),
    hasToken,
    remaining: () => remaining,
    resetAt: () => new Date(Date.now() + 600_000),
    getProject: request('getProject'),
    listRuns: request('listRuns'),
    getAttempt: request('getAttempt'),
    listJobs: request('listJobs'),
  };
}
