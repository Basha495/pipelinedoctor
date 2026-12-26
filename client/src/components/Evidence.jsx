import { countOf, formatDate, formatMinutes } from '../format.js';

const NO_STEPS = 'No steps were measured.';

// Everything behind the diagnosis: which builds were read, and every finding with a link to its real build.
export default function Evidence({ report }) {
  const { coverage, fixes, flaky, unneeded, setup } = report;
  const flakyFixes = fixes.filter((fix) => fix.type === 'flaky'); // one for each workflow, with links

  return (
    <section className="evidence" aria-labelledby="evidence-title">
      <h2 id="evidence-title">What this is based on</h2>
      <Coverage {...coverage} />

      <Finding
        title="Likely random failures"
        found={flaky.runs.length > 0 && `${countOf(flaky.runs.length, 'build')}, ${formatMinutes(flaky.totalWastedMinutes)}`}
        nothing="No checked build failed and then passed on the same commit."
      >
        <p>These builds failed, and then passed on a re-run of the same commit. So the code was likely not the cause.</p>
        {flakyFixes.map(({ workflowName, evidence }) => (
          <div key={evidence[0].runId}>
            <h4><code>{workflowName}</code></h4>
            <ul className="builds">
              {evidence.map(({ runId, url, minutes }) => (
                <li key={runId}><a href={url}>Build {runId}</a> {formatMinutes(minutes)} lost</li>
              ))}
            </ul>
          </div>
        ))}
        {flaky.failedJobs.length > 0 && (
          <>
            <h4>Jobs that failed in the builds that were looked into</h4>
            <ul>
              {flaky.failedJobs.map(({ url, jobName, workflowName, count }) => (
                <li key={url}>
                  <a href={url}><code>{jobName}</code></a> in <code>{workflowName}</code> failed {countOf(count, 'time')}
                </li>
              ))}
            </ul>
          </>
        )}
      </Finding>

      <Finding
        title="Outdated builds that kept running"
        found={unneeded.runs.length > 0 && `${countOf(unneeded.runs.length, 'build')}, ${formatMinutes(unneeded.totalWastedMinutes)}`}
        nothing="No outdated builds were found. Builds of the default branch are not checked, because every commit there is worth building."
      >
        <p>A newer commit had already started its own build, so the rest of these builds was likely not needed.</p>
        <ul>
          {unneeded.runs.map(({ runId, newerRunId, url, workflowName, wastedMinutes }) => (
            <li key={runId}>
              <a href={url}>Build {runId}</a> of <code>{workflowName}</code> kept running for{' '}
              {formatMinutes(wastedMinutes)} after build {newerRunId} replaced it
            </li>
          ))}
        </ul>
      </Finding>

      <Finding
        title="Slow install and setup steps"
        found={setup.flagged.length > 0 && countOf(setup.flagged.length, 'step')}
        nothing={coverage.sampledRuns > 0 ? 'No install or setup step took at least 60 seconds and 20% of its job.' : NO_STEPS}
      >
        <StepList steps={setup.flagged} />
      </Finding>

      <Finding
        title="Slowest steps"
        found={setup.slowestSteps.length > 0 && countOf(setup.slowestSteps.length, 'step')}
        nothing={NO_STEPS}
      >
        <StepList steps={setup.slowestSteps} />
      </Finding>
    </section>
  );
}

function Coverage({ from, to, finishedRuns, uncheckedRuns, sampledRuns }) {
  if (finishedRuns === 0) {
    return <p>There were no finished builds to read, so there is nothing to measure yet.</p>;
  }
  return (
    <dl className="facts">
      <dt>Builds read</dt>
      <dd>{countOf(finishedRuns, 'finished build')}, from {formatDate(from)} to {formatDate(to)}</dd>
      {uncheckedRuns > 0 && (
        <>
          <dt>Not checked</dt>
          <dd>{countOf(uncheckedRuns, 'build')} left out of the random failures, because not all of their attempts could be read</dd>
        </>
      )}
      <dt>Steps measured</dt>
      <dd>
        {sampledRuns > 0
          ? `In the newest ${countOf(sampledRuns, 'successful build')} of workflows that take a minute or more`
          : 'None: there was no successful build of a workflow that takes a minute or more'}
      </dd>
    </dl>
  );
}

// One kind of finding. The browser opens and closes the details by itself, also with the keyboard.
function Finding({ title, found, nothing, children }) {
  if (!found) {
    return (
      <div className="finding">
        <h3>{title}</h3>
        <p>{nothing}</p>
      </div>
    );
  }
  return (
    <details className="finding">
      <summary>
        <h3>{title}</h3> <span>{found}</span>
      </summary>
      {children}
    </details>
  );
}

function StepList({ steps }) {
  return (
    <ul>
      {steps.map(({ url, stepName, jobName, workflowName, medianSeconds, shareOfJob }) => (
        <li key={`${url} ${stepName}`}>
          <a href={url}><code>{stepName}</code></a> in <code>{workflowName}</code>, job <code>{jobName}</code>: usually{' '}
          {formatMinutes(medianSeconds / 60)}, {Math.round(shareOfJob * 100)}% of the job
        </li>
      ))}
    </ul>
  );
}
