import { AppError } from '../errors.js';

const API = 'https://api.github.com';

// These errors are built from fixed text only. The original error is never passed on,
// because it could contain the request, and the request contains the token.
const githubFailed = () =>
  new AppError(502, 'GITHUB_FAILED', 'GitHub did not answer properly. Please try again in a few minutes.');

// Also used before a scan starts, when too few requests are left for all of it.
export function limitReached(until, reason = "GitHub's request limit is reached.") {
  const seconds = Math.max(1, Math.ceil((until.getTime() - Date.now()) / 1000));
  const time = until.toISOString().slice(0, 16).replace('T', ' ');
  return new AppError(429, 'GITHUB_LIMIT', `${reason} Try again after ${time} UTC.`, {
    'Retry-After': String(seconds),
  });
}

// Reads a header as a whole number, or null if it is missing or not a number.
function numberHeader(response, name) {
  const text = response.headers.get(name);
  return /^\d+$/.test(text ?? '') ? Number(text) : null;
}

// Every GitHub request goes through here. `fetch` is passed in so tests can use a pretend one.
export function createGitHubClient({ fetch, token, timeoutMs = 15000 }) {
  let remaining = null;
  let resetAt = null;

  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  // Downloads the reply, or gives up after timeoutMs. The time covers the body too.
  async function download(path) {
    const controller = new AbortController();
    let timer;
    const timeout = new Promise((resolve, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error('timeout'));
      }, timeoutMs);
    });
    const reply = async () => {
      const response = await fetch(API + path, { headers, signal: controller.signal });
      return { response, body: response.ok ? await response.json() : null };
    };
    try {
      return await Promise.race([reply(), timeout]);
    } catch {
      throw githubFailed();
    } finally {
      clearTimeout(timer);
    }
  }

  function checkStatus(response) {
    if (response.ok) return;
    if (response.status === 404) {
      throw new AppError(404, 'PROJECT_NOT_FOUND', 'GitHub has no public project with this name. Check the spelling.');
    }
    if (response.status === 401) {
      throw new AppError(502, 'GITHUB_TOKEN_REJECTED', 'GitHub rejected the token. Check GITHUB_TOKEN in the .env file.');
    }
    if (response.status === 403 || response.status === 429) {
      // GitHub has two limits: one per hour (remaining is 0) and one for asking too fast (retry-after).
      const retryAfter = numberHeader(response, 'retry-after');
      if (retryAfter !== null) throw limitReached(new Date(Date.now() + retryAfter * 1000));
      if (remaining === 0 && resetAt) throw limitReached(resetAt);
      if (response.status === 429) throw limitReached(new Date(Date.now() + 60_000));
    }
    throw githubFailed();
  }

  // `pick` takes the part we need. If it isn't there, the reply is not what we expected.
  async function get(path, pick) {
    const { response, body } = await download(path);
    remaining = numberHeader(response, 'x-ratelimit-remaining') ?? remaining;
    const reset = numberHeader(response, 'x-ratelimit-reset');
    if (reset !== null) resetAt = new Date(reset * 1000);

    checkStatus(response);
    const result = pick(body);
    if (!result) throw githubFailed();
    return result;
  }

  return {
    hasToken: Boolean(token),
    remaining: () => remaining,
    resetAt: () => resetAt,
    getProject: (owner, name) =>
      get(`/repos/${owner}/${name}`, (body) => body?.full_name && body),
    listRuns: (owner, name) =>
      get(`/repos/${owner}/${name}/actions/runs?per_page=100`, (body) => body?.workflow_runs),
    async getAttempt(owner, name, runId, n) {
      try {
        return await get(`/repos/${owner}/${name}/actions/runs/${runId}/attempts/${n}`, (body) => body?.id && body);
      } catch (error) {
        if (error.status === 404) return null; // this build was deleted in the meantime
        throw error;
      }
    },
    async listJobs(owner, name, runId, n) {
      const ask = (size) =>
        get(`/repos/${owner}/${name}/actions/runs/${runId}/attempts/${n}/jobs?per_page=${size}`, (body) => body?.jobs);
      try {
        return await ask(100);
      } catch (error) {
        if (error.status === 404) return []; // this build was deleted in the meantime
        // GitHub gives up on very long lists. A shorter one is enough, because we only need examples.
        if (error.code === 'GITHUB_FAILED') return ask(30);
        throw error;
      }
    },
  };
}
