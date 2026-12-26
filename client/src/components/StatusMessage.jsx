import Shape from './Shape.jsx';

const SHAPES = { busy: 'ring', info: 'circle', error: 'triangle' };

// Says what is happening. Screen readers read an error at once, and the rest when they are free.
export default function StatusMessage({ kind, title, children }) {
  return (
    <div className={`message message-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <Shape name={SHAPES[kind]} />
      <div>
        <p className="message-title">{title}</p>
        {children}
      </div>
    </div>
  );
}
