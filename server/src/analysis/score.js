const MIN_RUNS = 10;

// Starts at 100 and takes points off for each problem. The limits stop one problem from
// deciding everything. Each penalty is rounded, so the numbers on the page add up to the score.
export function calculateScore({ finishedRuns, flakyShare, unneededPercent, setupShare }) {
  const penalties = {
    flaky: Math.round(Math.min(40, flakyShare * 200)),
    unneeded: Math.round(Math.min(30, unneededPercent)),
    setup: Math.round(Math.min(30, setupShare * 75)),
  };
  if (finishedRuns < MIN_RUNS) return { score: null, grade: null, penalties };

  const score = 100 - penalties.flaky - penalties.unneeded - penalties.setup;
  return { score, grade: gradeFor(score), penalties };
}

function gradeFor(score) {
  if (score >= 80) return 'Healthy';
  if (score >= 60) return 'Needs attention';
  return 'Unhealthy';
}
