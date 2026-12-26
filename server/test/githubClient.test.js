import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inspect } from 'node:util';
import { createGitHubClient } from '../src/github/client.js';

const TOKEN = 'secret-test-token';

// A pretend GitHub that always gives the same reply, and remembers what was asked.
function clientReplying(body, { status = 200, headers = {}, token } = {}) {
  const calls = [];
  const fetch = async (url, options) => {
    calls.push({ url, headers: options.headers });
    const text = typeof body === 'string' ? body : JSON.stringify(body);
    return new Response(text, { status, headers });
  };
  return { client: createGitHubClient({ fetch, token }), calls };
}

const getError = (promise) => promise.then(
  () => assert.fail('expected an error'),
  (error) => error,
);

const inTenMinutes = () => Math.floor(Date.now() / 1000) + 600;

test('asks the right addresses and returns the useful part of each reply', async () => {
  const project = clientReplying({ full_name: 'vitejs/vite' });
  assert.deepEqual(await project.client.getProject('vitejs', 'vite'), { full_name: 'vitejs/vite' });

  const runs = clientReplying({ total_count: 1, workflow_runs: [{ id: 7 }] });
  assert.deepEqual(await runs.client.listRuns('vitejs', 'vite'), [{ id: 7 }]);

  const attempt = clientReplying({ id: 7, run_attempt: 2 });
  assert.deepEqual(await attempt.client.getAttempt('vitejs', 'vite', 7, 2), { id: 7, run_attempt: 2 });

  const jobs = clientReplying({ total_count: 1, jobs: [{ name: 'test' }] });
  assert.deepEqual(await jobs.client.listJobs('vitejs', 'vite', 7, 2), [{ name: 'test' }]);

  const base = 'https://api.github.com/repos/vitejs/vite';
  assert.deepEqual([project, runs, attempt, jobs].map(({ calls }) => calls[0].url), [
    base,
    `${base}/actions/runs?per_page=100`,
    `${base}/actions/runs/7/attempts/2`,
    `${base}/actions/runs/7/attempts/2/jobs?per_page=100`,
  ]);
});

// Real case (denoland/deno): GitHub gives up after 10 seconds when it has to list 100 jobs with all their steps.
test('asks for fewer jobs when the long list fails, but only once', async () => {
  const listJobs = async (statusOf) => {
    const sizes = [];
    const client = createGitHubClient({
      fetch: async (url) => {
        const size = new URL(url).searchParams.get('per_page');
        sizes.push(size);
        return Response.json({ jobs: [{ name: 'test' }] }, { status: statusOf(size) });
      },
    });
    const result = await client.listJobs('denoland', 'deno', 7, 1).catch((error) => error.code);
    return { sizes, result };
  };
  assert.deepEqual(await listJobs((size) => (size === '100' ? 502 : 200)), { sizes: ['100', '30'], result: [{ name: 'test' }] });
  assert.deepEqual(await listJobs(() => 502), { sizes: ['100', '30'], result: 'GITHUB_FAILED' });
  assert.deepEqual(await listJobs(() => 429), { sizes: ['100'], result: 'GITHUB_LIMIT' }); // asking again would make it worse
});

test('sends the token only when there is one', async () => {
  const withToken = clientReplying({ full_name: 'a/b' }, { token: TOKEN });
  await withToken.client.getProject('a', 'b');
  assert.equal(withToken.calls[0].headers.Authorization, `Bearer ${TOKEN}`);
  assert.equal(withToken.client.hasToken, true);

  const without = clientReplying({ full_name: 'a/b' });
  await without.client.getProject('a', 'b');
  assert.ok(!('Authorization' in without.calls[0].headers));
  assert.equal(without.client.hasToken, false);
});

test('sends only the headers GitHub needs, and nothing about this project', async () => {
  const { client, calls } = clientReplying({ full_name: 'a/b' });
  await client.getProject('a', 'b');
  assert.deepEqual(calls[0].headers, {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  });
});

test('remembers how many requests are left and when the limit resets', async () => {
  const reset = inTenMinutes();
  const { client } = clientReplying({ full_name: 'a/b' }, {
    headers: { 'x-ratelimit-remaining': '42', 'x-ratelimit-reset': String(reset) },
  });
  assert.equal(client.remaining(), null);
  assert.equal(client.resetAt(), null);
  await client.getProject('a', 'b');
  assert.equal(client.remaining(), 42);
  assert.deepEqual(client.resetAt(), new Date(reset * 1000));
});

test('404 means the project was not found', async () => {
  const { client } = clientReplying({ message: 'Not Found' }, { status: 404 });
  const error = await getError(client.getProject('a', 'b'));
  assert.equal(error.status, 404);
  assert.equal(error.code, 'PROJECT_NOT_FOUND');
});

// Some projects clean up old builds by themselves, so one can disappear between two requests.
test('a build that was deleted in the meantime is no error', async () => {
  const { client } = clientReplying({ message: 'Not Found' }, { status: 404 });
  assert.equal(await client.getAttempt('a', 'b', 7, 1), null);
  assert.deepEqual(await client.listJobs('a', 'b', 7, 1), []);
  assert.equal((await getError(client.listRuns('a', 'b'))).code, 'PROJECT_NOT_FOUND');
});

test('a used-up limit is 429 with the reset time and Retry-After', async () => {
  for (const status of [403, 429]) {
    const reset = inTenMinutes();
    const { client } = clientReplying({}, {
      status,
      headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) },
    });
    const error = await getError(client.getProject('a', 'b'));
    assert.equal(error.status, 429);
    assert.equal(error.code, 'GITHUB_LIMIT');
    const time = new Date(reset * 1000).toISOString().slice(11, 16);
    assert.ok(error.message.includes(`${time} UTC`), error.message);
    const seconds = Number(error.headers['Retry-After']);
    assert.ok(seconds > 590 && seconds <= 600, `Retry-After was ${seconds}`);
  }
});

test('retry-after from GitHub is also a limit, even with requests left', async () => {
  for (const status of [403, 429]) {
    const { client } = clientReplying({}, {
      status,
      headers: { 'retry-after': '30', 'x-ratelimit-remaining': '4000', 'x-ratelimit-reset': String(inTenMinutes()) },
    });
    const error = await getError(client.getProject('a', 'b'));
    assert.equal(error.code, 'GITHUB_LIMIT');
    assert.equal(error.headers['Retry-After'], '30');
  }
});

test('a 429 without any details asks to wait a minute', async () => {
  const { client } = clientReplying({}, { status: 429 });
  const error = await getError(client.getProject('a', 'b'));
  assert.equal(error.code, 'GITHUB_LIMIT');
  assert.equal(error.headers['Retry-After'], '60');
});

test('a 403 that is not about limits is a GitHub failure', async () => {
  const { client } = clientReplying({}, { status: 403, headers: { 'x-ratelimit-remaining': '50' } });
  assert.equal((await getError(client.getProject('a', 'b'))).code, 'GITHUB_FAILED');
});

test('401 is 502 and says to check GITHUB_TOKEN', async () => {
  const { client } = clientReplying({}, { status: 401, token: TOKEN });
  const error = await getError(client.getProject('a', 'b'));
  assert.equal(error.status, 502);
  assert.equal(error.code, 'GITHUB_TOKEN_REJECTED');
  assert.match(error.message, /GITHUB_TOKEN/);
});

test('a GitHub error or an unreadable reply is 502 GITHUB_FAILED', async () => {
  const broken = [
    clientReplying({}, { status: 500 }),
    clientReplying('<html>not json'),
    clientReplying('null'),
    clientReplying({ message: 'no runs here' }),
  ];
  for (const { client } of broken) {
    const error = await getError(client.listRuns('a', 'b'));
    assert.equal(error.status, 502);
    assert.equal(error.code, 'GITHUB_FAILED');
  }
});

test('gives up when GitHub never answers, or stops halfway through', async () => {
  const never = () => new Promise(() => {});
  const stuckBody = async () => ({ ok: true, status: 200, headers: new Headers(), json: never });
  for (const fetch of [never, stuckBody]) {
    const client = createGitHubClient({ fetch, timeoutMs: 20 });
    const started = Date.now();
    const error = await getError(client.getProject('a', 'b'));
    assert.equal(error.status, 502);
    assert.equal(error.code, 'GITHUB_FAILED');
    assert.ok(Date.now() - started < 1000);
  }
});

test('no error ever contains the token', async () => {
  const replies = [401, 403, 404, 429, 500].map((status) => async () => new Response(TOKEN, { status }));
  const failures = [
    ...replies,
    async () => new Response(`not json ${TOKEN}`),
    async () => { throw new Error(`bad header ${TOKEN}`, { cause: new Error(TOKEN) }); },
  ];
  for (const fetch of failures) {
    const client = createGitHubClient({ fetch, token: TOKEN });
    const error = await getError(client.getProject('a', 'b'));
    assert.ok(error.code, 'should be one of our own errors');
    // inspect prints the message, stack, cause and every other property.
    const everything = inspect(error, { depth: null, showHidden: true }) + JSON.stringify(error);
    assert.ok(!everything.includes(TOKEN), `${error.code} contains the token`);
  }
});
