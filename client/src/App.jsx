import { useEffect } from 'react';
import { Link, Route, Routes, useLocation, useNavigationType } from 'react-router';
import ProgressPage from './pages/ProgressPage.jsx';
import ProjectsPage from './pages/ProjectsPage.jsx';
import ReportPage from './pages/ReportPage.jsx';

export default function App() {
  const staticDemo = import.meta.env.VITE_STATIC_DEMO === 'true';
  useScrollToTarget();
  return (
    <>
      <header className="site-header">
        <div className="site-nav">
          <Link className="brand" to="/">
            <svg className="brand-mark" viewBox="0 0 40 40" aria-hidden="true">
              <rect x="1" y="1" width="38" height="38" rx="12" />
              <path d="M7 21h8l3-7 5 14 4-9h6" />
            </svg>
            <span>Pipeline<span>Doctor</span></span>
          </Link>
          <nav className="top-nav" aria-label="Main navigation">
            <Link to="/#how-it-works">How it works</Link>
            <Link to="/sample">Sample report</Link>
            {staticDemo
              ? <a className="nav-action" href="https://github.com/Basha495/pipelinedoctor">View project <span aria-hidden="true">↗</span></a>
              : <Link className="nav-action" to="/#scan">Scan a project <span aria-hidden="true">↗</span></Link>}
          </nav>
        </div>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<ProjectsPage staticDemo={staticDemo} />} />
          <Route path="/scans/:id" element={<ReportPage />} />
          <Route path="/sample" element={<ReportPage sample />} />
          <Route path="/projects/:owner/:name" element={<ProgressPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
    </>
  );
}

// React Router changes the page without loading it, so the browser doesn't scroll by itself.
// A link such as /#scan goes to that part, and every other link starts at the top.
function useScrollToTarget() {
  const { hash, key } = useLocation();
  const navigationType = useNavigationType();

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else if (navigationType !== 'POP') document.documentElement.scrollTop = 0; // "back" keeps its old place
  }, [hash, key, navigationType]);
}

function NotFoundPage() {
  return (
    <>
      <h1>Page not found</h1>
      <p>This address does not exist. <Link to="/">Go to your projects</Link></p>
    </>
  );
}
