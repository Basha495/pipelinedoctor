# Code0 log

This log records four defined tasks completed with Code0 (the CodeZero VS Code extension, version 2.3.9). I set the requirements, made decisions during the tasks, reviewed the results and performed the independent checks described below. Claude Code helped prepare prompts and supporting tests or styles on some tasks; each entry separates that work from Code0’s implementation.

Each entry names Claude Code’s supporting contribution so it remains distinct from Code0’s implementation and my decisions and review.

| Task | Result | Commit |
|---|---|---|
| 1. Find random failures | `server/src/analysis/flakyService.js` | [`d7eacea`](https://github.com/Basha495/pipeline-doctor/commit/d7eacea) |
| 2. Scan history route | `GET /api/projects/:owner/:name/scans` and 8 tests | [`904339b`](https://github.com/Basha495/pipeline-doctor/commit/904339b) |
| 3. Health report | `client/src/components/HealthReport.jsx` | [`b348662`](https://github.com/Basha495/pipeline-doctor/commit/b348662) |
| 4. Copy summary button | Code0 wrote `client/src/components/CopySummary.jsx` and its 9 tests | [`a88d1be`](https://github.com/Basha495/pipeline-doctor/commit/a88d1be) |

The commits are in the [original repository](https://github.com/Basha495/pipeline-doctor), where the app was built. The test counts below are from the day of each task. The app has more tests now.

## Setup, 24 Dec 2026 (not counted as a task)

- I signed in, connected OpenRouter for a free model, and had the project indexed.
- Problem 1: Code0 could not add the project, because it had no Git remote. Pushing it to GitHub fixed that.
- Problem 2: the chat was set to GitHub Copilot CLI, which isn't installed. The next try, with another setting, worked.
- First question to Code0: explain the main folders in simple words, without changing files. The answer was right in general. Claude Code compared it with the repository and found three wrong details: it called the chat a Claude Code session, it mentioned TypeScript (there is none), and it said "Express/Fastify" (the server uses only Express).

## Task 1: find random failures, 24-25 Dec 2026

**AI-assisted implementation**
- Code0, with a free model through OpenRouter, wrote a plan and then `findFlakyRuns(attempts)`. It finds builds that failed and then passed on a re-run, and adds up the wasted minutes.
- Claude Code wrote the prompt and the 10 tests before Code0 started. At my request it also clicked the approval and run buttons in Code0.

**My decisions and review**
- My brief set the rule and its examples, and that this function would be a Code0 task.
- I sent the prompt unchanged. Afterwards I asked Code0 why it copies the list before sorting, and had it work through one more case: fail 12, success, fail 5, success.

**Mistakes identified and corrections made**
- Code0's plan promised 13 tests, but the file has 10. Claude Code noticed this before the code was written.
- Code0 said the copy in `[...group].sort()` protects the caller's list. Claude Code removed the copy in a test version and all 10 tests still passed, so that reason was wrong. The copy is harmless and stayed.
- Code0 first guessed 12 minutes for the extra case, ran it, and corrected itself to 17.

**Independent verification**
- I ran the 10 tests in my own terminal, and all passed.
- Claude Code read the code, tried four unusual cases, and ran all 43 server tests.

**Final outcome**
- Accepted without changes to the code. Every report uses this function.

## Task 2: scan history route, 25 Dec 2026

**AI-assisted implementation**
- Code0 planned the route, wrote 8 tests and showed them failing (117 passed, 8 failed), then added the route and showed all 125 passing.
- The free model stopped with a provider error (404) after reading some files. Code0 then used Claude (Opus 5.6) in the same chat.
- Claude Code wrote the prompt and two follow-up messages, connected Claude to Code0, and pressed "Run all".

**My decisions and review**
- I sent the prompt unchanged, chose Claude as the new provider, and approved Code0's plan.

**Mistakes identified and corrections made**
- Claude Code broke the route on purpose in four ways, and the tests noticed three. They don't notice a missing sort, because the database index already returns the newest scan first. The sort stays, because MongoDB promises no order without it. The gap in the tests is still there.
- Code0 worked on a new branch. Claude Code moved the work to `main` before the commit.

**Independent verification**
- I opened the route in my browser for vitejs/vite. It listed four scans, newest first, with the scores 100, 100, 99 and 99.
- Claude Code read the code, ran all 125 server tests again, and tried the route with two real scans.

**Final outcome**
- Accepted without changes to the code. The progress page uses this route.

## Task 3: health report, 25 Dec 2026

**AI-assisted implementation**
- Code0, with Claude (Opus 5.6), planned and wrote the main part of the report page: the score, the diagnosis in plain words, the calculation, and the top three fixes with links. It noticed by itself that two slow steps can share a build number, and handled that.
- Claude Code wrote the tests, the styles, the example reports and the prompt beforehand. With my permission it also sent the prompt, approved the plan and pressed "Run all".

**My decisions and review**
- My brief set what the report must show, and that it must work at 375 px and by keyboard.
- I allowed Claude Code to operate Code0 for this task, so I did not approve this plan myself.

**Mistakes identified and corrections made**
- A long step name made the page too wide for a phone. Claude Code found this with a newer sample. The cause was its own stylesheet, not Code0's component, and it fixed that.
- Known weak point, named by Code0: a waste of a few seconds reads "0 min". Not changed.

**Independent verification**
- I opened the sample report on the public website and read it. It showed the score of 87, the diagnosis, the calculation and the three fixes.
- Claude Code read the code, ran all 46 page tests again, and separately looked at the page at 1280 and 375 px.

**Final outcome**
- Accepted without changes to the component. It is the main part of every report.

## Task 4: copy summary button, 25 Dec 2026

**AI-assisted implementation**
- Code0, with Claude (Opus 5.6), wrote a plan, then 9 tests, then the button that copies the report as plain text. It added tests that the prompt didn't ask for, such as a second click after a failure.
- Claude Code wrote the prompt and the style. With my permission it also sent the prompt, approved the plan and pressed "Run all".

**My decisions and review**
- I agreed during planning to add this feature as the fourth Code0 task.
- I allowed Claude Code to operate Code0 for this task, so I did not approve this plan myself.

**Mistakes identified and corrections made**
- No mistake was found in the code.
- Known weak point, named by Code0: "Copied" stays until the next click or until you leave the page. It might also stay when you go straight from one report to another, which was not tested. Not changed.

**Independent verification**
- I clicked the button and pasted a real summary. Copying and pasting work.
- Claude Code read the code, ran all 55 page tests again, and clicked the button in a browser with and without a clipboard.

**Final outcome**
- Accepted without changes to the code. The button is on every report that has builds.
