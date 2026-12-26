import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { getSample, getScan } from '../api.js';
import BuildTimeline from '../components/BuildTimeline.jsx';
import CopySummary from '../components/CopySummary.jsx';
import Evidence from '../components/Evidence.jsx';
import FixRecipes from '../components/FixRecipes.jsx';
import HealthReport from '../components/HealthReport.jsx';
import ReportNav from '../components/ReportNav.jsx';
import StatusMessage from '../components/StatusMessage.jsx';
import WhatIf from '../components/WhatIf.jsx';
import WorkflowTable from '../components/WorkflowTable.jsx';
import { formatDate } from '../format.js';

const ASK_AGAIN_MS = 2000;

// Shows one scan: while it runs, when it fails, and its report. `sample` shows the saved sample instead.
export default function ReportPage({ sample = false }) {
  const { id } = useParams();
  const [scan, setScan] = useState(null);
  const [error, setError] = useState(null);
  const [tries, setTries] = useState(1);

  useEffect(() => {
    let timer;
    let hasLeft = false;

    // Asks for the scan, and asks again every 2 seconds until it is finished.
    async function load() {
      try {
        const answer = await (sample ? getSample() : getScan(id));
        if (hasLeft) return;
        setScan(answer);
        setError(null); // it can still be there from another scan
        if (answer.status === 'running') timer = setTimeout(load, ASK_AGAIN_MS);
      } catch (problem) {
        if (!hasLeft) setError(problem);
      }
    }
    load();

    // React calls this when you leave the page.
    return () => {
      hasLeft = true;
      clearTimeout(timer);
    };
  }, [id, sample, tries]);

  function tryAgain() {
    setError(null);
    setTries(tries + 1); // this makes the effect above run again
  }

  if (error?.code === 'SCAN_NOT_FOUND') {
    return (
      <>
        <h1>Scan not found</h1>
        <StatusMessage kind="error" title={error.message} />
        <p><Link to="/">Go to your projects</Link></p>
      </>
    );
  }
  if (error) {
    return (
      <>
        <h1>Report</h1>
        <StatusMessage kind="error" title="The report could not be loaded">
          <p>{error.message}</p>
          <button type="button" onClick={tryAgain}>Try again</button>
        </StatusMessage>
      </>
    );
  }
  if (!scan) {
    return (
      <>
        <h1>Report</h1>
        <StatusMessage kind="busy" title="Loading the report" />
      </>
    );
  }
  if (scan.status === 'running') {
    return (
      <>
        <h1>Scanning <code>{scan.fullName}</code></h1>
        <StatusMessage kind="busy" title={scan.stage}>
          <p>The report opens here when it is ready. You can leave this page, and the scan goes on.</p>
        </StatusMessage>
      </>
    );
  }
  return (
    <>
      {sample && (
        <p className="sample-label">
          {import.meta.env.VITE_STATIC_DEMO === 'true'
            ? `Read-only demo: a saved real scan of ${scan.fullName} from ${formatDate(scan.finishedAt)}. Live scans and saved project history need the backend.`
            : `Sample data: a real scan of ${scan.fullName}, saved on ${formatDate(scan.finishedAt)}.`}
        </p>
      )}
      <h1><code>{scan.fullName}</code></h1>
      <p className="page-links">
        <span>Scanned on {formatDate(scan.finishedAt)}</span>
        <a href={`https://github.com/${scan.fullName}`}>Open it on GitHub</a>
        {!sample && <Link to={`/projects/${scan.fullName}`}>Progress and new scan</Link>}
      </p>
      <Result scan={scan} />
    </>
  );
}

function Result({ scan }) {
  if (scan.status === 'failed') {
    return (
      <StatusMessage kind="error" title="The scan failed">
        <p>{scan.failure.message}</p>
      </StatusMessage>
    );
  }
  if (scan.report.outcome === 'no_actions') {
    return (
      <>
        <h2>No GitHub Actions found</h2>
        <p>This project has no GitHub Actions builds, so there is nothing to check. It may use another build service.</p>
      </>
    );
  }
  return (
    <>
      <ReportNav report={scan.report} />
      <HealthReport report={scan.report} />
      <CopySummary scan={scan} />
      <WhatIf report={scan.report} />
      <BuildTimeline timeline={scan.report.timeline} />
      <FixRecipes fixes={scan.report.fixes} />
      <WorkflowTable workflows={scan.report.workflows} />
      <Evidence report={scan.report} />
    </>
  );
}
