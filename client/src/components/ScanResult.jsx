import Grade from './Grade.jsx';
import Shape from './Shape.jsx';

function describe({ status, outcome }) {
  if (status === 'running') return { shape: 'ring', tone: 'plain', words: 'Scanning' };
  if (status === 'failed') return { shape: 'cross', tone: 'serious', words: 'Scan failed' };
  if (outcome === 'no_actions') return { shape: 'ring', tone: 'plain', words: 'No GitHub Actions' };
  return { shape: 'ring', tone: 'plain', words: 'Not enough data' };
}

// How a scan ended, in a few words. Used by the list of projects and by the progress page.
export default function ScanResult({ scan }) {
  if (scan.grade) return <Grade grade={scan.grade} score={scan.score} />;

  const { shape, tone, words } = describe(scan);
  return (
    <span className={`result tone-${tone}`}>
      <Shape name={shape} /> {words}
    </span>
  );
}
