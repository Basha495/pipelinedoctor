import { useState } from 'react';

// A starting point for each kind of problem. ${{ }} is GitHub's own way to write a value.
const RECIPES = [
  {
    type: 'unneeded',
    title: 'Cancel outdated builds',
    where: 'Add this at the top level of the workflow file. A new commit in a pull request then stops the older build. Other builds always finish.',
    code: `concurrency:
  group: \${{ github.workflow }}-\${{ github.event.pull_request.number || github.run_id }}
  cancel-in-progress: true`,
  },
  {
    type: 'setup',
    title: 'Cache what setup downloads',
    where: 'An example for Node.js and npm. Use it in place of your setup step. The setup actions for Python, Java and Go can cache too.',
    code: `- uses: actions/setup-node@v4
  with:
    node-version: 22
    cache: npm`,
  },
  {
    type: 'flaky',
    title: 'Make a random failure show itself',
    where: 'Add this to the failing job on a test branch. It runs the job five times on the same commit. If only some of them fail, the job is likely flaky. Remove it afterwards.',
    code: `strategy:
  fail-fast: false
  matrix:
    attempt: [1, 2, 3, 4, 5]`,
  },
];

// Workflow code to copy, only for the kinds of problems that this report found.
export default function FixRecipes({ fixes }) {
  const needed = RECIPES.filter(({ type }) => fixes.some((fix) => fix.type === type));
  if (needed.length === 0) return null;
  return (
    <section className="record" aria-labelledby="recipes-title">
      <h2 id="recipes-title">Ready-to-copy fixes</h2>
      <div>
        {needed.map((recipe) => (
          <Recipe key={recipe.type} {...recipe} workflows={workflowsOf(fixes, recipe.type)} />
        ))}
      </div>
    </section>
  );
}

// "CI, End-to-end": every workflow with this kind of problem, once.
function workflowsOf(fixes, type) {
  const names = fixes.filter((fix) => fix.type === type).map((fix) => fix.workflowName);
  return [...new Set(names)].join(', ');
}

function Recipe({ title, where, code, workflows }) {
  const [message, setMessage] = useState('');

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setMessage('Copied');
    } catch {
      setMessage('Your browser could not copy this. Select the text instead.');
    }
  }

  return (
    <article className="recipe">
      <h3>{title}</h3>
      <p>{where}</p>
      <p className="hint">Found in: {workflows}</p>
      <pre tabIndex={0} aria-label={`Code: ${title}`}><code>{code}</code></pre>
      <div className="recipe-copy">
        <button type="button" aria-label={`Copy: ${title}`} onClick={copy}>Copy</button>
        <span role="status">{message}</span>
      </div>
    </article>
  );
}
