const RADIUS = 52;
const LENGTH = 2 * Math.PI * RADIUS;

// The score as a ring that fills up. The number is real text, so the drawing itself is hidden from screen readers.
export default function ScoreRing({ score }) {
  return (
    <div className="ring">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle className="ring-back" cx="60" cy="60" r={RADIUS} />
        <circle className="ring-front" cx="60" cy="60" r={RADIUS} strokeDasharray={LENGTH} strokeDashoffset={LENGTH * (1 - score / 100)} />
      </svg>
      <p><strong>{score}</strong><span> of 100</span></p>
    </div>
  );
}
