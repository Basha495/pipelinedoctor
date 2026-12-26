// The three problems that cost points, in the order of the report.
export const PROBLEMS = [
  { type: 'flaky', label: 'Random failures', tone: 'preview-blue', minutesOf: (report) => report.flaky.totalWastedMinutes },
  { type: 'unneeded', label: 'Outdated builds', tone: 'preview-purple', minutesOf: (report) => report.unneeded.totalWastedMinutes },
  { type: 'setup', label: 'Slow setup', tone: 'preview-lime', minutesOf: (report) => report.minutesCouldSave },
];

// What the score would be without the `fixed` problems, such as ['flaky'], and the minutes that saves.
export function scoreAfter(report, fixed) {
  let score = 100;
  let minutes = 0;
  for (const { type, minutesOf } of PROBLEMS) {
    if (fixed.includes(type)) minutes += minutesOf(report);
    else score -= report.penalties[type];
  }
  return { score, minutes, grade: gradeFor(score) };
}

// The same borders as in server/src/analysis/score.js.
function gradeFor(score) {
  if (score >= 80) return 'Healthy';
  if (score >= 60) return 'Needs attention';
  return 'Unhealthy';
}

// Adds the type to the list, or takes it out when it is already there.
export const toggle = (types, type) =>
  types.includes(type) ? types.filter((other) => other !== type) : [...types, type];
