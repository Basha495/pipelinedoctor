// An error from the server: a code for the program and a message for the reader.
import sample from './fixtures/sample.json';

export class ApiError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

// Every request goes through here, so every page gets the same kind of error.
async function callApi(path, { method = 'GET', body } = {}) {
  const options = { method };
  if (body) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
  }

  let response;
  let answer = null;
  try {
    response = await fetch(`/api${path}`, options);
    if (response.status !== 204) answer = await response.json(); // 204 means "done, nothing to say"
  } catch {
    throw new ApiError('NO_ANSWER', 'PipelineDoctor got no answer. Check that the server is running, then try again.');
  }
  if (!response.ok) throw new ApiError(answer.error.code, answer.error.message);
  return answer;
}

// `id`, `owner` and `name` can come from the page's address, where anybody can type anything.
// Encoding them stops something like "../projects" from turning into another request.
export const startScan = (project) => callApi('/scans', { method: 'POST', body: { project } });
export const getScan = (id) => callApi(`/scans/${encodeURIComponent(id)}`);
export const listProjects = () => callApi('/projects');
export const deleteProject = (fullName) => callApi(`/projects/${fullName}`, { method: 'DELETE' });
export const listScans = (owner, name) =>
  callApi(`/projects/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/scans`);
export const getSample = () => import.meta.env.VITE_STATIC_DEMO === 'true' ? Promise.resolve(sample) : callApi('/sample');
