import { useState } from 'react';
import { countOf, formatMinutes } from '../format.js';
import { PROBLEMS, scoreAfter, toggle } from '../whatIf.js';
import Grade from './Grade.jsx';
import ScoreRing from './ScoreRing.jsx';

// Lets the reader tick problems, and shows the score as if they were fixed.
export default function WhatIf({ report }) {
  const [fixed, setFixed] = useState([]);
  const found = PROBLEMS.filter(({ type, minutesOf }) => report.penalties[type] > 0 || minutesOf(report) > 0);
  if (report.score === null || found.length === 0) return null;

  const { score, grade, minutes } = scoreAfter(report, fixed);
  return (
    <section className="record" aria-labelledby="what-if-title">
      <h2 id="what-if-title">What if you fixed it?</h2>
      <div className="what-if">
        <fieldset>
          <legend>Tick a problem to see the estimated score without it.</legend>
          {found.map(({ type, label }) => (
            <label key={type}>
              <input type="checkbox" checked={fixed.includes(type)} onChange={() => setFixed(toggle(fixed, type))} />
              {label}
              <span>+{report.penalties[type]}</span>
            </label>
          ))}
        </fieldset>
        <div className="what-if-result" role="status">
          <ScoreRing score={score} />
          <Grade grade={grade} />
          <p>
            {fixed.length === 0
              ? 'This is the score now.'
              : `That would likely have saved about ${formatMinutes(minutes)} in the last ${countOf(report.coverage.finishedRuns, 'finished build')}.`}
          </p>
        </div>
      </div>
    </section>
  );
}
