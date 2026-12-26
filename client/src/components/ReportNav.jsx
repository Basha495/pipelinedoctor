import { useEffect, useState } from 'react';

// Links to the parts of the report. It marks the part that is on the screen.
export default function ReportNav({ report }) {
  const [current, setCurrent] = useState('diagnosis-title');
  const parts = [
    { id: 'diagnosis-title', name: 'Diagnosis' },
    report.fixes.length > 0 && { id: 'fixes-title', name: 'Fixes' },
    report.score !== null && report.fixes.length > 0 && { id: 'what-if-title', name: 'What if' },
    report.timeline?.length > 0 && { id: 'timeline-title', name: 'Timeline' },
    report.fixes.length > 0 && { id: 'recipes-title', name: 'Code to copy' },
    report.workflows?.length > 0 && { id: 'workflows-title', name: 'Workflows' },
    { id: 'evidence-title', name: 'Evidence' },
  ].filter(Boolean);

  useEffect(() => {
    // The current part is the last one whose title has passed the upper part of the screen.
    function update() {
      const titles = [...document.querySelectorAll('.report-nav a')].map((link) => document.getElementById(link.hash.slice(1)));
      const passed = titles.filter((title) => title && title.getBoundingClientRect().top < 220);
      if (passed.length > 0) setCurrent(passed.at(-1).id);
    }
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  return (
    <nav className="report-nav" aria-label="Parts of this report">
      {parts.map(({ id, name }) => (
        <a key={id} href={`#${id}`} aria-current={current === id ? 'true' : undefined}>{name}</a>
      ))}
    </nav>
  );
}
