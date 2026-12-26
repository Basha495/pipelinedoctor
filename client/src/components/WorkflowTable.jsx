import { useState } from 'react';
import { formatMinutes } from '../format.js';

const minutesOrDash = (minutes) => (minutes === null ? '–' : formatMinutes(minutes));
const percentOrDash = (share) => (share === null ? '–' : `${Math.round(share * 100)}%`);

const COLUMNS = [
  { key: 'runs', label: 'Builds', show: String },
  { key: 'successRate', label: 'Passed', show: percentOrDash },
  { key: 'medianMinutes', label: 'Usual time', show: minutesOrDash },
  { key: 'longestMinutes', label: 'Longest', show: minutesOrDash },
  { key: 'totalMinutes', label: 'Total time', show: minutesOrDash },
];

// Every workflow with its numbers. Scans from before this table existed have no `workflows`.
export default function WorkflowTable({ workflows = [] }) {
  const [sort, setSort] = useState({ key: 'totalMinutes', direction: 'descending' });
  const [search, setSearch] = useState('');
  if (workflows.length === 0) return null;

  // The first click on a column shows its highest number first, and the next one turns it around.
  function sortBy(key) {
    const turnAround = sort.key === key && sort.direction === 'descending';
    setSort({ key, direction: turnAround ? 'ascending' : 'descending' });
  }

  const shown = workflows
    .filter(({ workflowName }) => workflowName.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => compare(a[sort.key], b[sort.key], sort.direction));

  return (
    <section className="record" aria-labelledby="workflows-title">
      <h2 id="workflows-title">Workflows compared</h2>
      <div>
        <div className="workflow-filter">
          <label htmlFor="workflow-search">Find a workflow</label>
          <input id="workflow-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        {shown.length === 0 ? <p>No workflow has this name.</p> : (
          <div className="table-scroll" tabIndex={0} role="group" aria-label="Table of workflows">
            <table className="workflows">
              <thead>
                <tr>
                  <th scope="col">Workflow</th>
                  {COLUMNS.map(({ key, label }) => (
                    <th key={key} scope="col" aria-label={label} aria-sort={sort.key === key ? sort.direction : undefined}>
                      <button type="button" onClick={() => sortBy(key)}>{label}</button>
                      {sort.key === key && <span aria-hidden="true">{sort.direction === 'descending' ? ' ↓' : ' ↑'}</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((workflow) => (
                  <tr key={workflow.workflowId}>
                    <th scope="row">{workflow.workflowName}</th>
                    {COLUMNS.map(({ key, show }) => <td key={key}>{show(workflow[key])}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="hint">Click a column to sort. Passed leaves out cancelled builds. Usual time is the median of the builds that passed.</p>
      </div>
    </section>
  );
}

// Unknown values (null) always go last.
function compare(a, b, direction) {
  if (a === null || b === null) return (a === null) - (b === null);
  return direction === 'descending' ? b - a : a - b;
}
