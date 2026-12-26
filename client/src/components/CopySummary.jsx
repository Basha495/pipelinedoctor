import { useState } from 'react';
import { countOf, formatDate, formatMinutes } from '../format.js';
import StatusMessage from './StatusMessage.jsx';

const MAX_FIXES = 3;

// A button that copies the report as plain text, to paste into a chat or an issue.
export default function CopySummary({ scan }) {
  const [result, setResult] = useState(null); // null, 'copied' or 'failed'

  async function copy() {
    setResult(null); // removes the old message, so a second click is visible too
    try {
      // Some pages have no navigator.clipboard. That is an error here too, so it also ends in the catch.
      await navigator.clipboard.writeText(summaryOf(scan));
      setResult('copied');
    } catch {
      setResult('failed');
    }
  }

  return (
    <div className="copy-summary">
      <button type="button" onClick={copy}>Copy summary</button>
      {result === 'copied' && <StatusMessage kind="info" title="Copied" />}
      {result === 'failed' && (
        <StatusMessage kind="error" title="The summary could not be copied">
          <p>Select the text on this page and copy it instead.</p>
        </StatusMessage>
      )}
    </div>
  );
}

// Collects the lines of the summary, and joins them into one text.
function summaryOf({ fullName, finishedAt, report }) {
  const { score, grade, minutesWasted, coverage, fixes } = report;
  const lines = [
    `PipelineDoctor report for ${fullName}`,
    score === null ? 'Score: not enough data' : `Score: ${score} of 100, ${grade}`,
    `Estimated build time wasted: ${formatMinutes(minutesWasted)} in ${countOf(coverage.finishedRuns, 'finished build')}`,
  ];

  if (fixes.length > 0) {
    lines.push('Fix these first:');
    fixes.slice(0, MAX_FIXES).forEach(({ title, minutesSaved }, i) => {
      lines.push(`${i + 1}. ${title} (saves about ${formatMinutes(minutesSaved)})`);
    });
  }
  lines.push(`Scanned on ${formatDate(finishedAt)}`);

  return lines.join('\n');
}
