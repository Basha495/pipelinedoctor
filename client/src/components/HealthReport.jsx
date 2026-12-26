import { countOf, formatMinutes } from '../format.js';
import Grade from './Grade.jsx';
import Shape from './Shape.jsx';

const MAX_FIXES = 3;
const MAX_BUILDS = 3; // links for each fix

// The main part of the report: how healthy the builds are, the time they likely waste, and what to fix first.
export default function HealthReport({ report }) {
  const hasScore = report.score !== null; // it is null when there were too few builds

  return (
    <>
      <section className="health" aria-labelledby="diagnosis-title">
        <div>
          {hasScore ? <Score score={report.score} grade={report.grade} /> : <NoScore />}
        </div>
        <div>
          <h2 id="diagnosis-title">Diagnosis</h2>
          <p className="diagnosis">{diagnosisOf(report)}</p>
          {hasScore && <Calculation penalties={report.penalties} />}
        </div>
      </section>
      {report.fixes.length > 0 && <Fixes fixes={report.fixes.slice(0, MAX_FIXES)} />}
    </>
  );
}

function Score({ score, grade }) {
  return (
    <>
      <p className="score-number"><strong>{score}</strong> of 100</p>
      <Grade grade={grade} />
      <div className="scale" aria-hidden="true" style={{ '--score': score }} />
    </>
  );
}

function NoScore() {
  return <span className="result"><Shape name="ring" /> Not enough data</span>;
}

// Collects the sentences that are true for this report, and joins them into one text.
function diagnosisOf({ score, minutesWasted, minutesCouldSave, fixes, coverage }) {
  const wasted = formatMinutes(minutesWasted);
  const sentences = [];

  if (score === null) {
    sentences.push(`A score needs at least 10 finished builds, and this scan found ${coverage.finishedRuns}.`);
    if (minutesWasted > 0) sentences.push(`An estimated ${wasted} of build time was wasted in them.`);
  } else {
    const builds = countOf(coverage.finishedRuns, 'finished build');
    sentences.push(minutesWasted > 0
      ? `An estimated ${wasted} of build time was wasted in the last ${builds}.`
      : `No wasted build time was found in the last ${builds}.`);
  }
  if (minutesCouldSave > 0) sentences.push(`Faster setup could save about ${formatMinutes(minutesCouldSave)}.`);
  if (score !== null && fixes.length === 0) sentences.push('There is nothing to fix.');

  return sentences.join(' ');
}

// The points that were taken off, one on each line, so the reader can check the score.
function Calculation({ penalties }) {
  return (
    <>
      <h3 id="calculation-title">How the score was calculated</h3>
      <ul className="calculation" aria-labelledby="calculation-title">
        <li>Start <strong>100</strong></li>
        <li>Likely random failures <strong>{minus(penalties.flaky)}</strong></li>
        <li>Outdated builds <strong>{minus(penalties.unneeded)}</strong></li>
        <li>Slow setup <strong>{minus(penalties.setup)}</strong></li>
      </ul>
    </>
  );
}

// 30 -> "-30", but 0 stays "0"
function minus(points) {
  return points === 0 ? '0' : `-${points}`;
}

// The keys are positions, because two fixes or builds can look the same, and these lists never change order.
function Fixes({ fixes }) {
  return (
    <section className="record" aria-labelledby="fixes-title">
      <h2 id="fixes-title">Fix these first</h2>
      <ol className="fixes" aria-labelledby="fixes-title">
        {fixes.map(({ title, advice, minutesSaved, evidence }, i) => (
          <li key={i}>
            <h3>{title}</h3>
            <p>{advice}</p>
            <p className="fix-saving">
              <span>Estimated saving: {formatMinutes(minutesSaved)}</span>
              {evidence.slice(0, MAX_BUILDS).map(({ runId, url }, j) => (
                <a key={j} href={url}>Build {runId}</a>
              ))}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
