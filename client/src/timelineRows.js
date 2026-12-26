const MINUTE = 60_000;

// Puts builds in one lane for each workflow, and says where each bar goes, in percent of the whole time.
// Builds that ran at the same time get different rows of their lane. `timeline` has the oldest first.
export function toLanes(timeline) {
  const startOf = (build) => Date.parse(build.startedAt);
  const endOf = (build) => startOf(build) + build.minutes * MINUTE;
  const from = Math.min(...timeline.map(startOf));
  const to = Math.max(...timeline.map(endOf));
  const percent = (ms) => (ms / (to - from)) * 100;

  const groups = Map.groupBy(timeline, (build) => build.workflowId);
  const lanes = [...groups.values()].map((group) => {
    const rowEnds = []; // when each row is free again
    const builds = group.map((build) => {
      const free = rowEnds.findIndex((end) => end <= startOf(build));
      const row = free === -1 ? rowEnds.length : free;
      rowEnds[row] = endOf(build);
      return { ...build, row, left: percent(startOf(build) - from), width: percent(build.minutes * MINUTE) };
    });
    return { workflowId: group[0].workflowId, workflowName: group[0].workflowName, builds, rows: rowEnds.length };
  });
  return { lanes, from, to };
}
