import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { deleteProject, listProjects } from '../api.js';
import ProblemExplorer from '../components/ProblemExplorer.jsx';
import ScanResult from '../components/ScanResult.jsx';
import StatusMessage from '../components/StatusMessage.jsx';
import sample from '../fixtures/sample.json';
import { formatDate, formatMinutes } from '../format.js';
import { useStartScan } from '../useStartScan.js';
import { PROBLEMS, scoreAfter, toggle } from '../whatIf.js';

export default function ProjectsPage({ staticDemo = false }) {
  const [projects, setProjects] = useState(null); // null until the server has answered
  const [loadError, setLoadError] = useState(null);
  const [notice, setNotice] = useState(null); // what happened to the last delete

  async function loadProjects() {
    setLoadError(null);
    try {
      const answer = await listProjects();
      setProjects(answer.projects);
    } catch (error) {
      setLoadError(error);
    }
  }

  useEffect(() => {
    if (!staticDemo) loadProjects();
  }, [staticDemo]);

  async function askAndDelete(fullName) {
    if (!window.confirm(`Delete ${fullName} and all of its scans? This can't be undone.`)) return;
    try {
      await deleteProject(fullName);
      setNotice({ kind: 'info', title: `${fullName} was deleted.` });
      await loadProjects();
    } catch (error) {
      setNotice({ kind: 'error', title: error.message });
    }
  }

  return (
    <>
      <section className="landing-hero" aria-labelledby="home-title">
        <div className="hero-copy">
          <p className="eyebrow"><span aria-hidden="true" /> CI clarity for GitHub Actions</p>
          <h1 id="home-title">What is wasting time in your builds?</h1>
          <p className="hero-lead">
            Find the slowdowns hiding in your build history, with evidence for what to fix first.
          </p>
          {staticDemo ? <DemoCallout /> : <ScanForm />}
          <ul className="trust-points" aria-label="How PipelineDoctor works">
            <li>No account needed</li>
            <li>Public projects only</li>
            <li>Every finding links to a build</li>
          </ul>
        </div>
        <SamplePreview />
      </section>

      <section className="how-section" id="how-it-works" aria-labelledby="how-title">
        <div className="section-heading">
          <p className="eyebrow">A clearer build story</p>
          <h2 id="how-title">From build history to your next fix.</h2>
        </div>
        <ol className="step-grid">
          <li>
            <span className="step-index">01</span>
            <h3>Scan recent runs</h3>
            <p>We read the latest GitHub Actions activity and measure the time spent in each job.</p>
          </li>
          <li>
            <span className="step-index">02</span>
            <h3>See likely waste</h3>
            <p>Random failures, outdated builds and slow setup are grouped into a readable report.</p>
          </li>
          <li>
            <span className="step-index">03</span>
            <h3>Follow the evidence</h3>
            <p>Open the original build, check the estimate and choose what to improve first.</p>
          </li>
        </ol>
      </section>

      <section className="checks-section" id="checks" aria-labelledby="checks-title">
        <div className="section-heading checks-heading">
          <p className="eyebrow">What gets checked</p>
          <h2 id="checks-title">Three places build minutes slip away.</h2>
          <p>Choose one to see how it wastes time, and how much of it the sample project had.</p>
        </div>
        <ProblemExplorer />
      </section>

      {!staticDemo && <section className="home-history" aria-labelledby="projects-title">
        <div className="history-heading">
          <div>
            <p className="eyebrow">Your workspace</p>
            <h2 id="projects-title">Your projects</h2>
          </div>
          <a className="text-link" href="#scan">Scan another project <span aria-hidden="true">↗</span></a>
        </div>
        <div>
          {notice && <StatusMessage {...notice} />}
          {loadError && (
            <StatusMessage kind="error" title="Your projects could not be loaded">
              <p>{loadError.message}</p>
              <button type="button" onClick={loadProjects}>Try again</button>
            </StatusMessage>
          )}
          {!projects && !loadError && <StatusMessage kind="busy" title="Loading your projects" />}
          {projects?.length === 0 && <p>No projects yet. Enter one above to scan it.</p>}
          {projects?.length > 0 && (
            <ul className="projects">
              {projects.map((project) => (
                <ProjectRow key={project.fullName} project={project} onDelete={askAndDelete} />
              ))}
            </ul>
          )}
        </div>
      </section>}

      <footer className="home-footer">
        <p>Build health, with receipts.</p>
        <Link to="/sample">Explore the sample report <span aria-hidden="true">↗</span></Link>
      </footer>
    </>
  );
}

function DemoCallout() {
  return (
    <div className="scan-form" id="scan">
      <p className="preview-label">Try the saved report</p>
      <p className="hint">This public preview is read-only. Open the sample to explore the findings and evidence.</p>
      <p><Link className="demo-action" to="/sample">Open sample report <span aria-hidden="true">↗</span></Link></p>
    </div>
  );
}

// A small working copy of the sample report: ticking a problem shows the score without it.
function SamplePreview() {
  const [fixed, setFixed] = useState([]);
  const { fullName, report } = sample;
  const { score, grade } = scoreAfter(report, fixed);

  return (
    <aside className="sample-preview" aria-label={`Sample report preview for ${fullName}`}>
      <div className="preview-topline">
        <span className="preview-tag"><span aria-hidden="true" /> SAMPLE REPORT</span>
        <span>{fullName}</span>
      </div>
      <div className="preview-main">
        <div className="preview-score-wrap" role="status">
          <div>
            <p className="preview-label">{fixed.length > 0 ? 'Estimated score after fixing' : 'Build health'}</p>
            <p className="preview-score">{score}<span>/100</span></p>
          </div>
          <span className="preview-grade"><span aria-hidden="true">✓</span> {grade}</span>
        </div>
        <p className="preview-waste"><strong>{formatMinutes(report.minutesWasted)}</strong> estimated build time wasted</p>
        <p className="preview-label">Try it: what if you fixed one of these?</p>
        <div className="preview-chart">
          {PROBLEMS.map(({ type, label, tone }) => (
            <label className="preview-bar-row" key={type}>
              <span className="preview-bar-label">
                <span>
                  <input type="checkbox" checked={fixed.includes(type)} onChange={() => setFixed(toggle(fixed, type))} /> {label}
                </span>
                <strong>{fixed.includes(type) ? '0' : `−${report.penalties[type]}`}</strong>
              </span>
              <span className="preview-track">
                <span className={tone} style={{ width: fixed.includes(type) ? 0 : `${report.penalties[type] * 10}%` }} />
              </span>
            </label>
          ))}
        </div>
        <details className="preview-explainer">
          <summary>How did this report get {report.score}?</summary>
          <p>
            It starts at 100. This sample loses {report.penalties.flaky} points for likely random failures,{' '}
            {report.penalties.unneeded} for outdated builds, and {report.penalties.setup} for slow setup.
          </p>
        </details>
        <div className="preview-footnote">
          <span>Based on {report.coverage.finishedRuns} finished builds</span>
          <Link to="/sample">Open report <span aria-hidden="true">↗</span></Link>
        </div>
      </div>
      <div className="preview-glow" aria-hidden="true" />
    </aside>
  );
}

function ScanForm() {
  const [name, setName] = useState('');
  const { start, starting, error } = useStartScan();

  function submit(event) {
    event.preventDefault(); // the browser would load the page again
    start(name);
  }

  return (
    <form className="scan-form" id="scan" onSubmit={submit}>
      <label htmlFor="project">GitHub project</label>
      <div className="scan-form-row">
        <input
          id="project"
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-describedby="project-hint"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck="false"
          required
        />
        <button className="primary" type="submit" disabled={starting}>Scan project</button>
      </div>
      <p className="quick-start">
        Quick start: <button type="button" onClick={() => setName('vitejs/vite')} disabled={starting}>Use vitejs/vite</button>
      </p>
      <p id="project-hint" className="hint">
        Type <code>owner/name</code> or paste a GitHub project link. The example fills this field; start the scan when you are ready.
      </p>
      {error && <StatusMessage kind="error" title={error.message} />}
      <p>New here? <Link to="/sample">Open a sample report</Link>. It works without internet.</p>
    </form>
  );
}

function ProjectRow({ project, onDelete }) {
  const { fullName, latestScan } = project;
  return (
    <li>
      <div className="project-name">
        {latestScan ? <Link to={`/scans/${latestScan.id}`}>{fullName}</Link> : fullName}
      </div>
      <div className="project-result">
        {latestScan ? <ScanResult scan={latestScan} /> : 'No scan'}
        {latestScan && <span className="hint">{formatDate(latestScan.startedAt)}</span>}
      </div>
      <div className="project-actions">
        <Link to={`/projects/${fullName}`} aria-label={`Progress of ${fullName}`}>Progress</Link>
        <button type="button" aria-label={`Delete ${fullName}`} onClick={() => onDelete(fullName)}>Delete</button>
      </div>
    </li>
  );
}
