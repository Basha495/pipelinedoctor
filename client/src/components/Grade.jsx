import Shape from './Shape.jsx';

const LOOKS = {
  Healthy: { shape: 'circle', tone: 'plain' },
  'Needs attention': { shape: 'diamond', tone: 'warning' },
  Unhealthy: { shape: 'triangle', tone: 'serious' },
};

// A grade as a shape and a word, so it can be read without seeing the colour. The score is optional.
export default function Grade({ grade, score }) {
  const { shape, tone } = LOOKS[grade];
  return (
    <span className={`result tone-${tone}`}>
      <Shape name={shape} />
      {score !== undefined && <strong>{score}</strong>} {grade}
    </span>
  );
}
