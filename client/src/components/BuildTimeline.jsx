import { useState } from 'react';
import { formatDate, formatMinutes } from '../format.js';
import { toLanes } from '../timelineRows.js';

const RESULTS = [
  { result: 'flaky', label: 'Likely random failure' },
  { result: 'outdated', label: 'Outdated' },
  { result: 'failed', label: 'Failed' },
  { result: 'cancelled', label: 'Cancelled' },
  { result: 'passed', label: 'Passed' },
];
const labelOf = (result) => RESULTS.find((item) => item.result === result).label;
const keyOf = (build) => `${build.runId}-${build.attempt}`;

// Draws every build on a time line. Scans from before it existed have no `timeline`.
export default function BuildTimeline({ timeline = [] }) {
  const [filter, setFilter] = useState(null); // one result, or null for all
  const [selected, setSelected] = useState(null);
  if (timeline.length === 0) return null;

  const { lanes, from, to } = toLanes(timeline);
  const isShown = (build) => filter === null || build.result === filter;
  const firstKey = keyOf(lanes.flatMap((lane) => lane.builds).find(isShown));

  function choose(result) {
    setFilter(filter === result ? null : result);
    setSelected(null);
  }

  // The left and right arrow keys go from bar to bar, so the tab key doesn't have to visit them all.
  function moveFocus(event) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault(); // the page would scroll
    const bars = [...event.currentTarget.querySelectorAll('.bar')];
    bars[bars.indexOf(document.activeElement) + step]?.focus();
  }

  return (
    <section className="record timeline" aria-labelledby="timeline-title">
      <h2 id="timeline-title">Every build, over time</h2>
      <div>
        <div className="chips" role="group" aria-label="Show only one kind of build">
          {RESULTS.map(({ result, label }) => {
            const count = timeline.filter((build) => build.result === result).length;
            return count > 0 && (
              <button key={result} type="button" className="chip" aria-pressed={filter === result} onClick={() => choose(result)}>
                <span className={`swatch bar-${result}`} aria-hidden="true" /> {label} <strong>{count}</strong>
              </button>
            );
          })}
        </div>
        <div className="build-details" data-testid="build-details">
          {selected ? (
            <>
              <span className={`swatch bar-${selected.result}`} aria-hidden="true" />
              <strong>{selected.workflowName}</strong>
              <span>{labelOf(selected.result)}</span>
              <span>{formatMinutes(selected.minutes)}</span>
              <span>{formatDate(selected.startedAt)}</span>
              <a href={selected.url}>Open on GitHub</a>
            </>
          ) : 'Point at a bar to see the build. Click it to open the build on GitHub.'}
        </div>
        <div className="lanes-scroll">
          <div className="lanes" onKeyDown={moveFocus}>
            {lanes.map((lane) => (
              <div className="lane" key={lane.workflowId}>
                <span className="lane-name" title={lane.workflowName}>{lane.workflowName}</span>
                <div className="lane-bars" style={{ '--rows': lane.rows }}>
                  {lane.builds.filter(isShown).map((build) => (
                    <a
                      key={keyOf(build)}
                      className={`bar bar-${build.result}`}
                      style={{ left: `${build.left}%`, width: `${build.width}%`, '--row': build.row }}
                      href={build.url}
                      tabIndex={keyOf(build) === firstKey ? 0 : -1}
                      aria-label={`Build ${build.runId} of ${build.workflowName}: ${labelOf(build.result)}, ${formatMinutes(build.minutes)}`}
                      onMouseEnter={() => setSelected(build)}
                      onFocus={() => setSelected(build)}
                    />
                  ))}
                </div>
              </div>
            ))}
            <div className="lane-times" aria-hidden="true">
              <span>{formatDate(from)}</span>
              <span>{formatDate(to)}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
