import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { listScans } from '../api.js';
import ScanResult from '../components/ScanResult.jsx';
import ScoreChart from '../components/ScoreChart.jsx';
import StatusMessage from '../components/StatusMessage.jsx';
import { formatDate } from '../format.js';
import { useStartScan } from '../useStartScan.js';

// Shows how the score of one project changes from scan to scan.
export default function ProgressPage() {
  const { owner, name } = useParams();
  const [history, setHistory] = useState(null);
  const [error, setError] = useState(null);
  const [tries, setTries] = useState(1);
  const newScan = useStartScan();

  useEffect(() => {
    listScans(owner, name).then(setHistory, setError);
  }, [owner, name, tries]);

  function tryAgain() {
    setError(null);
    setTries(tries + 1); // this makes the effect above run again
  }

  if (error?.code === 'PROJECT_NOT_FOUND') {
    return (
      <>
        <h1>Project not found</h1>
        <StatusMessage kind="error" title={error.message} />
        <p><Link to="/">Go to your projects</Link></p>
      </>
    );
  }
  if (error || !history) {
    return (
      <>
        <h1>Progress of <code>{owner}/{name}</code></h1>
        {error ? (
          <StatusMessage kind="error" title="The scans could not be loaded">
            <p>{error.message}</p>
            <button type="button" onClick={tryAgain}>Try again</button>
          </StatusMessage>
        ) : (
          <StatusMessage kind="busy" title="Loading the scans" />
        )}
      </>
    );
  }

  const { project, scans } = history;
  const scored = scans.filter((scan) => scan.score !== null).reverse(); // a chart starts with the oldest
  return (
    <>
      <h1>Progress of <code>{project.fullName}</code></h1>
      <div className="page-links">
        <button className="primary" type="button" disabled={newScan.starting} onClick={() => newScan.start(project.fullName)}>
          Scan again
        </button>
        <a href={project.url}>Open it on GitHub</a>
      </div>
      {newScan.error && <StatusMessage kind="error" title={newScan.error.message} />}

      <section className="record" aria-labelledby="chart-title">
        <h2 id="chart-title">Score over time</h2>
        <div>
          {scored.length > 1 && (
            <>
              <ScoreChart scans={scored} />
              <p className="hint">Dashed lines: healthy from 80, unhealthy below 60.</p>
            </>
          )}
          {scored.length === 1 && <p>One score so far. Fix something, scan again, and a chart here shows the difference.</p>}
          {scored.length === 0 && <p>No score yet. A project gets a score when it has at least 10 finished builds.</p>}
        </div>
      </section>

      <section className="record" aria-labelledby="scans-title">
        <h2 id="scans-title">Every scan</h2>
        <table>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Result</th>
            </tr>
          </thead>
          <tbody>
            {scans.map((scan) => (
              <tr key={scan.id}>
                <td><Link to={`/scans/${scan.id}`}>{formatDate(scan.startedAt)}</Link></td>
                <td><ScanResult scan={scan} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
