// Turns GitHub's JSON into the smaller objects the rest of the app uses.

// Null when there is no real time. GitHub writes the year 1 for a step that never really started.
function toDate(text) {
  const date = new Date(text ?? NaN);
  return date.getUTCFullYear() > 1 ? date : null;
}

// Seconds from start to end, or null when a time is missing or they are the wrong way round.
function secondsBetween(start, end) {
  if (!start || !end || end < start) return null;
  return (end - start) / 1000;
}

// Many steps are named after an action and its commit ID of 40 characters. 7 are enough to recognise it.
const shortName = (name) => name.replace(/@([0-9a-f]{7})[0-9a-f]{33}$/, '@$1');

// The key is lower case, so different capitals always mean the same project.
export function toProject(raw) {
  return {
    key: raw.full_name.toLowerCase(),
    fullName: raw.full_name,
    defaultBranch: raw.default_branch,
    url: raw.html_url,
  };
}

export function toAttempt(raw, projectKey) {
  // Not created_at: every attempt of a run shares it, so a later re-run would look days long.
  const startedAt = toDate(raw.run_started_at);
  // Until a run is finished, updated_at is only its latest change, not its end.
  const endedAt = raw.status === 'completed' ? toDate(raw.updated_at) : null;
  const seconds = secondsBetween(startedAt, endedAt);
  return {
    projectKey,
    runId: raw.id,
    attempt: raw.run_attempt,
    workflowId: raw.workflow_id,
    workflowName: raw.name ?? raw.path, // GitHub says the name can be missing
    event: raw.event,
    headBranch: raw.head_branch,
    // Missing when the fork was deleted. Lower case so it can be compared with projectKey.
    headRepo: raw.head_repository?.full_name?.toLowerCase() ?? null,
    commitSha: raw.head_sha,
    status: raw.status,
    conclusion: raw.conclusion,
    runCreatedAt: toDate(raw.created_at),
    startedAt,
    endedAt,
    durationMinutes: seconds === null ? null : seconds / 60,
    url: raw.html_url,
  };
}

export function toJob(raw, attempt) {
  const startedAt = toDate(raw.started_at);
  const endedAt = toDate(raw.completed_at);
  return {
    runId: attempt.runId,
    workflowId: attempt.workflowId,
    workflowName: attempt.workflowName,
    attempt: attempt.attempt,
    name: raw.name,
    url: raw.html_url,
    conclusion: raw.conclusion,
    startedAt,
    endedAt,
    seconds: secondsBetween(startedAt, endedAt),
    steps: (raw.steps ?? [])
      .map((step) => ({
        name: shortName(step.name),
        seconds: secondsBetween(toDate(step.started_at), toDate(step.completed_at)),
      }))
      .filter((step) => step.seconds !== null),
  };
}
