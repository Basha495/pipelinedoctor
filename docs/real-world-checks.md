# Checks against real projects

My project brief required the findings to be compared with GitHub's own pages. Claude Code did these checks on 25 December 2026: it scanned real public projects with PipelineDoctor and opened the builds on GitHub without signing in. It also fixed the problems below. Follow the links to repeat a check. GitHub deletes old runs after some time, so the links will not work forever.

## Findings compared with GitHub

All times are UTC.

| Kind | Build | The report says | GitHub's page says | Same? |
|---|---|---|---|---|
| Random failure | containerd/containerd, [CI](https://github.com/containerd/containerd/actions/runs/51726502698/attempts/1) | Failed, then passed on the same commit. 48.8 min lost. The job that failed: `E2E / Kubernetes Node` | Attempt 1: Failure, 48m 46s. [Latest attempt](https://github.com/containerd/containerd/actions/runs/51726502698): Success, same commit `09cb69b`. [The job](https://github.com/containerd/containerd/actions/runs/51726502698/job/159905290672) failed in 37m 4s | Yes |
| Random failure | containerd/containerd, [another CI run](https://github.com/containerd/containerd/actions/runs/51714667481/attempts/1) | Failed, then passed on the same commit. 43.2 min lost | Attempt 1: Failure, 43m 12s. [Latest attempt](https://github.com/containerd/containerd/actions/runs/51714667481): Success | Yes |
| Outdated build | containerd/containerd, [Fuzzing](https://github.com/containerd/containerd/actions/runs/51708651890) | Kept running for 16.0 min after a newer build replaced it | Started 02:21:33 and took 18m 15s, so it ended at 02:39:48. The [newer build](https://github.com/containerd/containerd/actions/runs/51708938617) of the same branch started at 02:23:47. That is 16 min 1 s | Yes |
| Outdated build | mui/material-ui, [CI](https://github.com/mui/material-ui/actions/runs/51576265526) | Kept running for 24.9 min after a newer build replaced it | Started 11:33:25 and took 28m 15s, so it ended at 12:01:40. The [newer build](https://github.com/mui/material-ui/actions/runs/51576802855) started at 11:36:45. That is 24 min 55 s | Yes |
| Slow setup | containerd/containerd, [Dependencies job](https://github.com/containerd/containerd/actions/runs/51714667481/job/159896663175) | `Run script/setup/install-dev-tools` took 2.2 min in this build | The step ran from 03:09:22 to 03:11:34. That is 2 min 12 s | Yes |
| Rightly not counted | apache/airflow, [Tests](https://github.com/apache/airflow/actions/runs/51738547645/attempts/1) | Passed on its second attempt, but is not called a random failure | Attempt 1: Action required. It waited for a maintainer's approval and never failed | Yes |

## What real projects taught us

The tests all passed before these checks. Real data still showed six problems. Each one now has a test that failed before the fix.

| Project | Problem | Now |
|---|---|---|
| electron/electron | A step seemed to take 2,026 years. GitHub writes the year 1 as the start of a step that never really started. The score was 61 | A time in the year 1 counts as missing. The score is 90 |
| vitejs/vite | An outdated build was reported, with the advice to cancel outdated builds. GitHub shows that build as "Cancelled", so vite already does this | A cancelled build is not reported. In the 14 other outdated builds found that day, the older build really ran to its end |
| containerd/containerd, apache/pulsar | The report blamed jobs such as `Report required job statuses`, which only say that another job failed | A job that started after another job had failed is not blamed |
| cilium/cilium, apache/airflow | "Cache the "Setup EKS cluster" step" is wrong advice, because that step starts a cluster | "Speed up the step", and caching only if it downloads or builds the same things every time |
| denoland/deno | The scan failed. GitHub gives up after 10 seconds when it must list 100 jobs with all of their steps | The app then asks for 30 jobs |
| containerd/containerd | Step names ended with a commit ID of 40 characters | The first 7 are shown |

## Limits seen on the way

- A scan reads the latest 100 runs. For a busy project like containerd that is about 10 hours, so the report always shows the dates.
- One request lists at most 100 jobs. A build of deno has 134, so 34 of them are not looked at.
