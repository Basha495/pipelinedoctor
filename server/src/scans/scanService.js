import { setTimeout as wait } from 'node:timers/promises';
import { buildReport } from '../analysis/report.js';
import { AppError, toAppError } from '../errors.js';
import { limitReached } from '../github/client.js';
import { toProject } from '../github/normalize.js';
import { BuildAttempt } from '../models/BuildAttempt.js';
import { Project } from '../models/Project.js';
import { Scan } from '../models/Scan.js';
import { parseProjectName } from '../projectName.js';
import { collectBuilds, requestsNeeded } from './collect.js';

const DUPLICATE_KEY = 11000; // MongoDB's error code when a unique index refuses a document

export function createScanService({ github, tryAgainMs = 5000 }) {
  // Checks the request and creates the scan. The work goes on in the background:
  // `finished` is a promise for its end, and only the tests wait for it.
  async function start(text) {
    const { owner, name } = parseProjectName(text);
    const project = toProject(await github.getProject(owner, name));
    checkAllowance(github);
    await saveProject(project);
    const scan = await createScan(project);
    return { scanId: scan.id, finished: run(scan.id, project) };
  }

  // Does the whole scan. It never throws: a problem is saved in the scan, where the page can show it.
  async function run(scanId, project) {
    try {
      const collected = await collectBuilds({
        github,
        project,
        findStored: (runIds) => findStoredAttempts(project.key, runIds),
        onStage: (stage) => updateScan(scanId, { stage }),
      });
      await updateScan(scanId, { stage: 'Writing the report' });
      await saveAttempts(collected.attempts);
      const report = buildReport({ ...collected, project });
      await updateScan(scanId, { status: 'done', finishedAt: new Date(), report });
    } catch (error) {
      const { code, message } = toAppError(error);
      await saveFailure(scanId, { status: 'failed', finishedAt: new Date(), failure: { code, message } });
    }
  }

  // The database itself may be the problem, so this keeps trying until it works again.
  // A scan that stays "running" would block its project: no new scan, and no way to delete it.
  async function saveFailure(scanId, changes) {
    while (true) {
      try {
        // Only while it is running: its report may be saved, and only the database's answer was lost.
        await Scan.updateOne({ _id: scanId, status: 'running' }, changes).exec();
        return;
      } catch (error) {
        console.error(error);
        await wait(tryAgainMs);
      }
    }
  }

  // A scan can't continue after a crash or a restart, so call this before accepting requests.
  async function recover() {
    await Scan.updateMany({ status: 'running' }, {
      status: 'failed',
      finishedAt: new Date(),
      failure: { code: 'SCAN_INTERRUPTED', message: 'The server stopped during this scan. Please scan again.' },
    });
  }

  return { start, recover };
}

// Refuses a scan that could run out of GitHub requests halfway.
function checkAllowance(github) {
  const left = github.remaining();
  const needed = requestsNeeded(github.hasToken);
  if (left === null || left >= needed) return; // null means GitHub didn't say, so just try
  throw limitReached(github.resetAt(), `A scan can need ${needed} GitHub requests, and you have ${left} left.`);
}

// Adds the project, or updates it if we already have it.
const saveProject = ({ key, ...details }) => Project.updateOne({ key }, details, { upsert: true }).exec();

async function createScan({ key, fullName }) {
  try {
    return await Scan.create({ projectKey: key, fullName });
  } catch (error) {
    if (error.code !== DUPLICATE_KEY) throw error;
    throw new AppError(409, 'SCAN_RUNNING', `${fullName} is already being scanned. Please wait for that scan to finish.`);
  }
}

const updateScan = (scanId, changes) => Scan.updateOne({ _id: scanId }, changes).exec();

// Only completed attempts: one that was still running last time must be read again.
const findStoredAttempts = (projectKey, runIds) =>
  BuildAttempt.find({ projectKey, runId: { $in: runIds }, status: 'completed' }).select('-_id').lean().exec();

// Adds new attempts and updates the ones we already have, so none is stored twice.
async function saveAttempts(attempts) {
  await BuildAttempt.bulkWrite(attempts.map((attempt) => ({
    updateOne: {
      filter: { projectKey: attempt.projectKey, runId: attempt.runId, attempt: attempt.attempt },
      update: { $set: attempt },
      upsert: true,
    },
  })));
}
