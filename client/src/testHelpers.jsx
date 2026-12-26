import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import App from './App.jsx';

// Answers for the pretend server below.
export const ok = (body, status = 200) => ({ status, body });
export const fail = (status, code, message) => ({ status, body: { error: { code, message } } });
export const OFFLINE = 'offline';

// Replaces the server. `replies` says what it answers, such as { 'GET /api/projects': ok(...) }.
// A list of answers is used one by one, and the last one repeats.
export function fakeServer(replies) {
  const requests = [];
  vi.stubGlobal('fetch', async (url, { method = 'GET', body } = {}) => {
    const name = `${method} ${url}`;
    requests.push(body ? { name, body: JSON.parse(body) } : { name });
    const answers = [replies[name]].flat();
    const asked = requests.filter((request) => request.name === name).length;
    const answer = answers[Math.min(asked, answers.length) - 1];
    if (answer === undefined) throw new Error(`The test has no answer for ${name}`);
    if (answer === OFFLINE) throw new TypeError('Failed to fetch');
    return new Response(answer.status === 204 ? null : JSON.stringify(answer.body), { status: answer.status });
  });
  return { requests, sent: (name) => requests.filter((request) => request.name === name) };
}

// Opens the whole app at an address, with a pretend server.
export function openApp(address, replies) {
  const server = fakeServer(replies);
  render(<MemoryRouter initialEntries={[address]}><App /></MemoryRouter>);
  return server;
}
