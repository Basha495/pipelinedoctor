# PipelineDoctor

**Find out what wastes your build time, and what to fix first.**

PipelineDoctor reads the GitHub Actions history of a public project. It gives one health score, an estimate of the minutes wasted, and the three fixes that would likely save the most time. Every finding links to the real build on GitHub.

**[Open the live demo](https://basha495.github.io/pipelinedoctor/)**: a read-only sample report of a real project. To scan a project yourself, [start the app](#start-the-app).

![The start page: scan a project, or try the sample report](docs/screenshots/home.png)

## Watch the video

https://github.com/user-attachments/assets/951ebce9-3e88-41c0-803d-4ce68cdd721f

A 3-minute cartoon: Bo, a tired build, meets Pip, the doctor, and they show the real app. It has computer voices and captions. If the player does not appear, [watch it here](https://basha495.github.io/pipelinedoctor/demo.mp4) or [download it](docs/pipelinedoctor-demo.mp4?raw=true) (MP4, 17 MB).

## The problem

Teams often know that their builds are slow or unreliable, but not why. The answer is spread over many build pages on GitHub.

PipelineDoctor answers two questions for a developer or the lead of a small team: what is wasting our build time, and what should we fix first?

## Features

- **Scan any public project** by its name or link. The page shows what the scan is doing.
- **Read a clear report**: a score from 0 to 100, how it was calculated, and the top three fixes with links to the builds behind them.
- **See every build on a timeline**, with the wasted ones marked.
- **Ask "what if?"** Tick a problem to see the estimated score without it.
- **Copy the fix**: ready-made workflow code for each kind of problem that was found, or a plain text summary for a chat or an issue.
- **Compare workflows** by success rate and time, in a table you can sort and search.
- **Follow the progress**: every scan is saved, and a chart shows how the score changes.

It works on a phone and by keyboard, and never shows a status by colour alone.

| The report | Every build on a timeline |
|---|---|
| ![Report: score 87, how it was calculated, and what to fix first](docs/screenshots/report.png) | ![Timeline: random failures are hatched and outdated builds are purple](docs/screenshots/timeline.png) |

## Start the app

You need [Node.js](https://nodejs.org) 22.12 or newer, and Git.

```bash
git clone https://github.com/Basha495/pipelinedoctor.git
cd pipelinedoctor
npm install
npm run dev
```

Wait for `Server ready`, then open http://localhost:5173. The app uses the ports 5173 and 4000, so both must be free. Stop it with Ctrl+C.

The app starts its own MongoDB. The first start downloads it once: about 630 MB on Windows, and under 100 MB on Mac and Linux. The data stays in the folder `.data`.

### Optional settings

Copy `.env.example` to `.env` and fill in one or both.

| Setting | Why |
|---|---|
| `GITHUB_TOKEN` | GitHub allows 60 requests an hour without a token, enough for one or two scans, and 5,000 with one. Create a [fine-grained token](https://github.com/settings/personal-access-tokens/new) for public repositories, without any permissions |
| `MONGODB_URI` | Your own MongoDB instead of the one that starts by itself |

## Try the demo

Steps 1 and 2 also work in the [live demo](https://basha495.github.io/pipelinedoctor/). The others need the full app.

| | Do this | You should see |
|---|---|---|
| 1 | Choose **Open a sample report** (**Open report** in the live demo) | A saved scan of containerd/containerd with a score of 87 |
| 2 | Under **What if you fixed it?**, tick the random failures | The estimated score goes from 87 to 92 |
| 3 | Go back, enter `vitejs/vite` and choose **Scan project** | The progress of the scan, then a report after about 10 seconds |
| 4 | Choose **Copy summary** and paste it somewhere | The result as plain text |
| 5 | Choose **Progress and new scan**, and scan again | A chart with one point for each scan |
| 6 | Scan `nobody/nothing` | "GitHub has no public project with this name. Check the spelling." |

![The progress page: the score of every scan](docs/screenshots/progress.png)

## How a scan works

1. **Check.** The server checks the name, asks GitHub if the project exists and if enough requests are left, and answers at once with the ID of the scan.
2. **Collect.** In the background, it reads the latest 100 runs, earlier attempts of re-runs, and the job times of up to 30 of them.
3. **Analyse.** Functions without any database or network find the problems, calculate the score and rank the fixes.
4. **Save.** The report is stored in MongoDB. The page asks every 2 seconds until it is ready.

It looks for three problems:

| Problem | How it is recognised | Points lost | At most |
|---|---|---|---|
| Random failure | A build failed, then passed on a re-run of the same commit | 2 for each percent of builds | 40 |
| Outdated build | A build kept running after a newer commit had started its own build on the same branch | 1 for each percent of build time wasted | 30 |
| Slow setup | An install or setup step usually takes at least 60 seconds and 20% of its job | 0.75 for each percent of job time | 30 |

A project starts at 100 points. From 80 it is healthy, from 60 it needs attention, and below that it is unhealthy. For example, 15% random failures (30 points), 4% outdated build time (4) and a third of the job time in slow setup (25) give 41.

With fewer than 10 finished builds there is no score, but the findings are still shown.

## Architecture

```mermaid
flowchart LR
  react["Pages in the browser<br>React"] -- "/api" --> express["Server<br>Express"]
  express -- "starts, and answers at once" --> scan["Background scan"]
  scan -- "reads builds and job times" --> github["GitHub API"]
  scan -- "builds in, report out" --> analysis["Analysis rules"]
  scan -- "saves builds and report" --> mongo[("MongoDB")]
  express -- "reads saved scans" --> mongo
```

| Part | Technology |
|---|---|
| Pages | React 19, React Router 7, Recharts 3, Vite 8, plain CSS |
| Server | Node.js, Express 5, Mongoose 9 |
| Database | MongoDB 7 |
| Tests | Node's test runner, Supertest, Vitest, Testing Library |

Everything is written in plain JavaScript.

```
client/src/pages        projects, report and progress
client/src/components   the parts of these pages
server/src/routes       the API
server/src/scans        starts a scan, and decides what to read
server/src/github       every request to GitHub
server/src/analysis     the rules, the score and the fixes
server/src/models       projects, builds and scans in MongoDB
docs                    design, checks, screenshots and video
.code0/tasks            the notes Code0 saved for its four tasks
```

### Decisions

- **No job queue.** A separate worker would be one more thing to install and explain. If the server stops during a scan, the next start marks that scan as failed.
- **One running scan per project.** A unique index in MongoDB decides this, so even two requests at the same moment cannot start two.
- **GitHub's limit is checked first.** A scan needs at most 91 requests with a token and 31 without. If fewer are left, it does not start.
- **Every attempt is timed by itself.** GitHub gives all attempts of a run the same creation time, so a re-run on the next day would look a day long.

<details>
<summary><strong>API routes</strong></summary>

| Request | Answer |
|---|---|
| `POST /api/scans` with `{ "project": "owner/name" }` | `202` and the ID of the scan |
| `GET /api/scans/:id` | The scan and its report |
| `GET /api/projects` | All projects with their newest scan |
| `GET /api/projects/:owner/:name/scans` | All scans of one project, newest first |
| `DELETE /api/projects/:owner/:name` | `204`. Also deletes its scans and builds |
| `GET /api/sample` | The saved sample |
| `GET /api/health` | `{ "status": "ok" }` |

Every error has the form `{ "error": { "code": "…", "message": "…" } }`: 400 for a bad project name, 404 for not found, 409 when a scan is already running, 429 when GitHub's limit is reached, and 502 when GitHub fails.

</details>

## What it can access

PipelineDoctor only reads from GitHub, and changes nothing there. Its own records go into its own database.

The GitHub token stays on the server. It is never logged, saved or sent to the browser, and errors from GitHub are replaced by fixed texts so that it cannot leak through one. There is no login, so the server listens only on your own computer.

## Run the tests

```bash
npm test
```

This runs 151 server tests and 76 page tests. They use a pretend GitHub and an empty MongoDB of their own, so they need no token and never touch your data.

`npm run build` checks that the pages can be built.

### Checked against GitHub

Findings from real projects were compared with GitHub's own pages:

| Project | The report says | GitHub's page says |
|---|---|---|
| containerd/containerd | Random failure, 48.8 min lost | Failed after 48m 46s, then passed on the same commit |
| containerd/containerd | Random failure, 43.2 min lost | Failed after 43m 12s, then passed |
| containerd/containerd | Outdated build, 16.0 min too long | Ran 16 min 1 s after the newer build started |
| mui/material-ui | Outdated build, 24.9 min too long | Ran 24 min 55 s after the newer build started |
| containerd/containerd | Setup step, 2.2 min | The step took 2 min 12 s |
| apache/airflow | Not a random failure | The first attempt only waited for approval |

Real projects also showed six problems that the tests had missed. All six are fixed, each with a new test. [Checks against real projects](docs/real-world-checks.md) has the links and details.

## Limitations

- **Public projects only**, and only those that use GitHub Actions.
- **A recent sample:** a scan reads the latest 100 runs. For a busy project that is only a few hours, so the report always shows its dates.
- **Estimates:** the minutes are time that passed, not minutes that GitHub bills. The score follows rules made for this app, not an industry standard.
- **Setup steps are found by name,** with words such as "install" and "setup". A step with an unusual name is missed.
- **Very large builds:** at most 100 jobs of a build are read, and builds longer than 6 hours are ignored.
- **The code to copy is a starting point.** The caching example is for Node.js.
- **Older saved scans** have no timeline or workflow table. Scan the project again to get them.

## My contribution and AI experience

I used AI assistants throughout this project, with Claude Code handling much of the implementation. I defined the problem and requirements, made the main decisions about the app’s scope, architecture, analysis rules and security constraints, and reviewed and checked the resulting work. The table below summarizes each tool’s contribution.

### My contribution

- **Requirements:** I wrote the project brief with the problem, the scope, the three rules, the score formula and the error format.
- **Architecture:** I chose the MERN stack, the background scan, the cap on GitHub requests, and a token that stays on the server.
- **Quality rules:** an approved plan before any code, failing tests first, and findings compared with GitHub's own pages.
- **Checks:** I ran the tests of the random failure rule, checked the scan history route in the browser, pasted a real summary, and reviewed the report and the website.
- **Corrections:** I noticed that the live demo still opened the old page, and I sent the website's design back because it was too plain.

### Assistant contributions

| Assistant | Part |
|---|---|
| Code0 (CodeZero 2.3.9) | Implemented the four tasks below: flaky-run analysis, the scan-history route, the main health-report component, and the copy-summary component. It used a free model for the first task and Claude for the code in the other three |
| Claude Code | Drafted the design and plan from my brief and wrote most of the original app and tests outside the four Code0 implementation tasks. It prepared Code0 prompts and supporting tests/styles, reviewed the code, compared findings with GitHub, then added report features and a stronger visual design, wrote documentation, and made the demo video |
| OpenAI Codex | Redesigned the landing page, set up the read-only live demo, added the example button and score explanation, clarified setup-fix links, and made other smaller additions |

I set the requirements and constraints, chose between proposed approaches, reviewed the work, and performed the independent checks described above and in the log. These roles overlap in collaboration, but Code0's four implementation tasks remain distinct from Claude Code's supporting work and the later Codex changes.

### Code0

Each task started with a written prompt and a plan, and ended with tests.

| Task | What Code0 did | How it was checked |
|---|---|---|
| [Find random failures](server/src/analysis/flakyService.js) | Wrote the function that finds builds which failed and then passed, and adds up the lost time | 10 tests written beforehand, which I also ran myself. Claude Code tried four unusual cases, and found that one of Code0's explanations was wrong |
| [Scan history route](server/src/routes/projects.js) | Wrote 8 failing tests, then the route | I approved the plan and checked the order in the browser. Claude Code broke the route on purpose in four ways; the tests noticed three |
| [Health report](client/src/components/HealthReport.jsx) | Wrote the main part of the report. Noticed that two slow steps can share a build number | Tests written beforehand. Claude Code checked it on a wide and a narrow screen. I read the finished report |
| [Copy summary](client/src/components/CopySummary.jsx) | Wrote 9 tests, then the button, with a clear message if the browser cannot copy | Claude Code tried it with and without a clipboard. I pasted a real summary |

Nothing in Code0's code was changed by hand. [CODE0_LOG.md](CODE0_LOG.md) has the full record: what was asked, who approved and checked it, and which mistakes were found.

## More

- [Design](docs/design.md) and [checks against real projects](docs/real-world-checks.md)
- This repository is the cleaned-up final version. The step-by-step commits are in the [original repository](https://github.com/Basha495/pipeline-doctor/commits/main)
- Ideas came from these open source tools, without copying code: [gh-workflow-stats](https://github.com/fchimpan/gh-workflow-stats) (workflow statistics), [gha-doctor](https://github.com/linnea-bakshi/gha-doctor) (findings as fixes, a health score), [actions-timeline](https://github.com/Kesin11/actions-timeline) (builds as bars) and [test-eyes](https://github.com/practicajs/test-eyes) (a searchable table)
