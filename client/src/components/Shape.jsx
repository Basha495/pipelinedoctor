// Small drawings that stand next to a word, so that nothing depends on colour alone.
const DRAWINGS = {
  ring: 'M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm0 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z',
  circle: 'M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Z',
  diamond: 'M8 0l8 8-8 8-8-8Z',
  triangle: 'M8 1l8 14H0Z',
  cross: 'M3 0L0 3l5 5-5 5 3 3 5-5 5 5 3-3-5-5 5-5-3-3-5 5Z',
};

export default function Shape({ name }) {
  return (
    <svg className={`shape shape-${name}`} viewBox="0 0 16 16" aria-hidden="true">
      <path d={DRAWINGS[name]} fillRule="evenodd" />
    </svg>
  );
}
