# PipelineDoctor design

I approved this design on 24 Dec 2026. Claude Code drafted it from my brief, and we settled the open questions together. The code follows this document.

## Why

Teams know their builds are slow or unreliable, but not why or what to fix first. PipelineDoctor reads a public GitHub project's build history and explains what is wasting time.

**Main user:** a developer or small-team lead.
**Flow:** enter owner/name > read the last 100 GitHub Actions runs > find problems > show a health score, minutes wasted and the top three fixes > scan again later to compare.
**It would be a failure if** it blamed builds that are fine, hid that numbers are estimates, or contained code I can't explain.

**Added on 25 Dec, after the first version:** a timeline of every build, a what-if score, fixed workflow snippets to copy, and a table of all workflows. The landing page was redesigned and the look became bolder than "Screens" describes. Ideas from similar projects, listed in the README.

**Out of scope:** login, private projects, other build systems, changing anything on GitHub, AI-written advice, dark mode.

## Approaches considered

1. **Background scan inside the Express process, page polls (chosen).** Easy to explain and nothing extra to run. A crash loses the running scan, so leftover scans are marked failed at startup.
2. Scan inside the request. Simpler, but the browser waits through dozens of GitHub calls.
3. A job queue with a separate worker. Survives crashes, but needs another service and more code than this app deserves.

## Technology

- Plain JavaScript ES modules, Node 22.12+ (developed on 22.15). npm workspaces: `server`, `client`.
- Express 5, Mongoose 9, React 19, Vite 8, React Router **7** (8 needs Node 22.22+), Recharts 3, plain CSS, bundled IBM Plex fonts (so it works offline).
- Server tests: Node's test runner and Supertest. Client tests: Vitest 5 with jsdom **28** (30 and up need Node 22.22+) and Testing Library.
- Everything is free. No Docker.

### Database

- `MONGODB_URI` set: use it. Not set: start a local MongoDB **7.0.37** through `mongodb-memory-server-core`, data in `.data/mongo`, engine `wiredTiger`, program cached in `~/.cache/mongodb-binaries` so clones share one download (about 600 MB, first run only).
- **Writes must be journaled** (`writeConcern: { w: 1, journal: true }`). Measured on Windows: with default settings, a write made just before stopping was lost on restart; with journaled writes none were. Always stop with `doCleanup: false`.

### GitHub

- One client module, with `fetch` passed in, so tests never call GitHub. 15-second timeout per request.
- `GITHUB_TOKEN` is optional, server-only, and never logged, saved, put in an error or sent to the browser. 60 requests an hour per IP address without it, 5,000 with it. Shared networks can use up the 60 before you start.
- Endpoints: `/repos/{owner}/{repo}`, `/actions/runs?per_page=100`, `/actions/runs/{id}/attempts/{n}`, `/actions/runs/{id}/attempts/{n}/jobs?per_page=100`.
- Per scan: at most 30 earlier attempts and jobs for 20 recent successful runs (10 and 10 without a token), plus jobs for up to 10 failed attempts with a token, 5 requests at a time. If GitHub can't deliver a list of 100 jobs, ask once more for 30. So a scan needs at most 91 requests with a token and 31 without.
- If the remaining allowance can't cover a full scan, refuse at the start with 429 and the reset time.
- Use GitHub's returned `full_name`, so renamed projects and different capitals map to one project.

## Data

- **Project:** `key` (lower-case full name, unique), `fullName`, `defaultBranch`, `url`.
- **BuildAttempt:** unique on `projectKey + runId + attempt`. Fields: `workflowId, workflowName, event, headBranch, headRepo, commitSha, status, conclusion, runCreatedAt, startedAt, endedAt, durationMinutes, url`. Finished attempts already stored are reused instead of fetched again.
- **Scan:** `projectKey, fullName, status (running | done | failed), stage, startedAt, finishedAt, failure { code, message }, report`. A unique partial index on `projectKey` where status is `running` allows one running scan per project, even for simultaneous requests.

Attempt times: start is `run_started_at`, end is `updated_at`. Never measure from the run's `created_at`, or a later re-run looks days long.

## Analysis rules

Checked against 100 real vitejs/vite runs on 24 Dec 2026: 62 counted after removing bots and skipped runs, and they covered only about 6.5 hours. So the report always shows the dates covered. All attempts of a run share one `created_at`, which confirms the attempt-time rule above.

Pure functions: no database, no network. Results are estimates: say "likely", never "certain". Durations are elapsed time, not billed minutes.

**What counts**
- Events: `push`, `pull_request`, `merge_group`, `schedule`, `workflow_dispatch`. Others (issue and comment bots) are ignored.
- Finished means `success`, `failure`, `timed_out` or `cancelled`. Skipped and other results are ignored.
- Impossible durations (zero, negative or over 6 hours) are ignored.

**1. Random failure (flaky).** An attempt ended in `failure` or `timed_out` and a later attempt of the same run succeeded. Wasted time is the total of the failed attempts before the last success.

| Attempts | Result |
|---|---|
| fail 12 min, success | flaky, 12 wasted |
| fail 12, fail 10, success | flaky, 22 wasted |
| fail 12, success, fail 5 | flaky, 12 wasted |
| fail, cancelled | not flaky |
| success only | not flaky |

A re-run whose earlier attempts were beyond the fetch limit, or were deleted during the scan, is **unchecked**: left out of the flaky share, and the report says how many.
Name the job that failed most often, from the jobs of up to 10 failed attempts. Don't count a job that started after another one had failed: it usually only reports that failure. This needs a token; without one, name only the workflow.

**2. Unneeded build.** A `push` or `pull_request` run kept going after a newer run was created for the same workflow, event, branch and source repository, with a different commit.
- Compare the source repository, because forks can use the same branch name. Skip the run if the source repository is unknown (deleted fork).
- Skip the default branch only when the source is the project itself. A fork's branch called `main` still counts.
- Wasted time runs from the earliest newer run's creation to the end of the older run's **first** attempt. Ignore under 1 minute.
- The newer run may still be running.
- Skip an older run that was cancelled. It was stopped already, usually because the project cancels outdated builds itself.
- Example: old run 10:00 to 10:12, newer created 10:04: 8 minutes wasted.
- A run that is also flaky counts only as flaky.

**3. Slow setup.** Sample the newest successful runs, skipping workflows whose median run is under 1 minute: they can't contain a 60-second step and would use up the sample. From the sampled successful runs, group steps by workflow, job and step name, and use the median. Flag install or setup steps that take at least 60 seconds **and** 20% of the job, and suggest caching. Also list the three slowest steps. GitHub's own "Set up job" and "Post ..." steps aren't setup steps.

**Minutes**
- "Estimated minutes wasted" is flaky + unneeded. Setup is shown separately as "could save".
- Setup saving for a workflow: for each sampled run take the job with the most flagged setup time (jobs run side by side), average these, multiply by that workflow's finished runs, and assume caching saves half. The report states this.

**Score.** Start at 100 and subtract:
- `min(40, flaky share x 200)`: flaky runs / checked finished runs
- `min(30, percent of minutes spent on unneeded builds)`: unneeded minutes / all finished attempt minutes
- `min(30, setup share x 75)`: flagged setup time / all sampled job time

Round each penalty, so the numbers shown add up to the score, and show how it was calculated. 80+ Healthy, 60-79 Needs attention, below 60 Unhealthy. With fewer than 10 finished runs show "Not enough data" and no score, but still show findings.
Example: 15 of 100 runs flaky, 4% of minutes unneeded, setup 4 of 12 minutes: 100 - 30 - 4 - 25 = 41, Unhealthy.

**Fixes.** One per problem type and workflow, ranked by estimated minutes saved, top three shown. Each links to the real GitHub runs behind it; for a random failure to the attempt that failed, because a run's own address opens the attempt that passed.

## API

| Route | Success | Errors |
|---|---|---|
| `GET /api/health` | 200 | |
| `POST /api/scans` `{ project: "owner/name" }` | 202 `{ scanId }` | 400, 404, 409, 429, 502 |
| `GET /api/scans/:id` | 200 scan | 404 |
| `GET /api/projects` | 200, newest scan included | |
| `DELETE /api/projects/:owner/:name` | 204, removes its scans and attempts | 400, 404, 409 while scanning |
| `GET /api/projects/:owner/:name/scans` (Code0) | 200, newest first | 400, 404 |
| `GET /api/sample` | 200 saved sample | |

One error format: `{ error: { code, message } }`, with messages users can act on. 400 bad project name, 404 not found or private, 409 already scanning, 429 GitHub's limit reached (reset time in the message, plus `Retry-After`), 502 GitHub failed or rejected the token.

The name, project and allowance are checked before replying; the rest runs in the background. A project without Actions finishes with a friendly explanation. If GitHub fails partway, that scan is marked failed and earlier scans stay. Scans left running by a crash are marked failed at startup.

## Screens

1. **Projects** `/`: enter a name, see past scans, open the sample, delete (asks first).
2. **Health report** `/scans/:id` and `/sample`: diagnosis in plain words, score, minutes wasted, top three fixes, then evidence, sample size and dates covered.
3. **Progress** `/projects/:owner/:name`: scores over time.

It should feel like a clear medical chart, not a generic admin dashboard: cool white paper, navy ink, thin chart lines, one amber for warnings, one red for serious problems, monospace for build names. Loading, empty and error states, keyboard use, status that doesn't rely on colour, and a layout that works at 375px.

**Sample:** a real containerd/containerd scan, saved with its date and clearly labelled as sample data. It has all three kinds of findings; vitejs/vite turned out to have none. Progress history comes from real scans on 25 Dec, never invented.

## Limitations to state in the README

Public GitHub Actions projects only, a sample of recent runs, estimated time, and a score based on my own rules rather than an industry standard.

## Done means

All tests pass with output shown, a fresh clone runs with `npm install` and `npm run dev`, a real project can be scanned in a browser, the saved sample works offline, and the token appears nowhere in the code, logs or browser.
