import { useState } from 'react';
import sample from '../fixtures/sample.json';
import { countOf, formatMinutes } from '../format.js';

const { flaky, unneeded, setup, minutesCouldSave } = sample.report;

// Each part of a bar has a start and a length in percent. `wasted` parts are the problem.
const PROBLEMS = [
  {
    name: 'Random failures',
    text: 'A build fails. Someone presses "re-run", and it passes on the same commit. The code was likely fine, so the first try was wasted.',
    rows: [
      { label: 'First try', parts: [{ start: 0, length: 48, text: 'Failed', wasted: true }] },
      { label: 'Re-run', parts: [{ start: 50, length: 50, text: 'Passed' }] },
    ],
    found: `${countOf(flaky.runs.length, 'build')}, an estimated ${formatMinutes(flaky.totalWastedMinutes)} wasted`,
  },
  {
    name: 'Outdated builds',
    text: 'A newer commit has already started its own build, but the old build keeps running. Nobody is waiting for its result any more.',
    rows: [
      { label: 'Old commit', parts: [{ start: 0, length: 34, text: 'Useful' }, { start: 34, length: 36, text: 'Outdated', wasted: true }] },
      { label: 'New commit', parts: [{ start: 34, length: 66, text: 'Running' }] },
    ],
    found: `${countOf(unneeded.runs.length, 'build')}, an estimated ${formatMinutes(unneeded.totalWastedMinutes)} wasted`,
  },
  {
    name: 'Slow setup',
    text: 'Every build downloads and installs the same things again before the real work starts. A cache could likely save about half of that.',
    rows: [
      { label: 'Now', parts: [{ start: 0, length: 44, text: 'Install', wasted: true }, { start: 44, length: 56, text: 'Tests' }] },
      { label: 'With a cache', parts: [{ start: 0, length: 22, text: 'Install' }, { start: 22, length: 56, text: 'Tests' }] },
    ],
    found: `${countOf(setup.flagged.length, 'slow step')}, about ${formatMinutes(minutesCouldSave)} to save`,
  },
];

// Explains the three problems with a small moving drawing.
export default function ProblemExplorer() {
  const [chosen, setChosen] = useState(0);
  const { name, text, rows, found } = PROBLEMS[chosen];
  return (
    <div className="explorer">
      <div className="chips" role="group" aria-label="Choose a problem">
        {PROBLEMS.map((problem, i) => (
          <button key={problem.name} type="button" className="chip" aria-pressed={i === chosen} onClick={() => setChosen(i)}>
            {problem.name}
          </button>
        ))}
      </div>
      {/* The key makes a new panel for each problem, so its drawing starts again. */}
      <div className="explorer-panel" key={name} data-testid="problem-panel" aria-live="polite">
        <div className="drawing">
          {rows.map(({ label, parts }) => (
            <div className="drawing-row" key={label}>
              <span>{label}</span>
              <div>
                {parts.map((part) => (
                  <span
                    key={part.text}
                    className={part.wasted ? 'part part-wasted' : 'part'}
                    style={{ left: `${part.start}%`, width: `${part.length}%`, animationDelay: `${part.start * 8}ms` }}
                  >
                    {part.text}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p>{text}</p>
        <p className="explorer-found"><strong>In the sample report:</strong> {found}</p>
      </div>
    </div>
  );
}
