import { Router } from 'express';
import { AppError } from '../errors.js';
import { BuildAttempt } from '../models/BuildAttempt.js';
import { Project } from '../models/Project.js';
import { Scan } from '../models/Scan.js';
import { parseProjectName } from '../projectName.js';

export function projectRoutes() {
  const router = Router();

  router.get('/', async (req, res) => {
    const [projects, newestScans] = await Promise.all([Project.find().lean(), findNewestScans()]);
    const scanByKey = new Map(newestScans.map((scan) => [scan.projectKey, toSummary(scan)]));
    const list = projects
      .map(({ key, fullName, url }) => ({ fullName, url, latestScan: scanByKey.get(key) ?? null }))
      .sort((a, b) => (b.latestScan?.startedAt ?? 0) - (a.latestScan?.startedAt ?? 0));
    res.json({ projects: list });
  });

  // Every scan of one project, newest first, to show how its score changes over time.
  router.get('/:owner/:name/scans', async (req, res) => {
    const { key: projectKey, fullName, url } = await findProject(req.params);
    const scans = await Scan.find({ projectKey }).sort({ startedAt: -1 }).lean();
    res.json({ project: { fullName, url }, scans: scans.map(toSummary) });
  });

  router.delete('/:owner/:name', async (req, res) => {
    const { key: projectKey, fullName } = await findProject(req.params);
    if (await Scan.exists({ projectKey, status: 'running' })) {
      throw new AppError(409, 'SCAN_RUNNING', `${fullName} is being scanned. Delete it after the scan has finished.`);
    }
    // The project goes last. If this stops halfway, it is still in the list and can be deleted again.
    await Promise.all([Scan.deleteMany({ projectKey }), BuildAttempt.deleteMany({ projectKey })]);
    await Project.deleteOne({ key: projectKey });
    res.status(204).end();
  });

  return router;
}

// Finds the project named in the address, or answers with 400 or 404.
async function findProject(params) {
  const { owner, name } = parseProjectName(`${params.owner}/${params.name}`);
  const project = await Project.findOne({ key: `${owner}/${name}`.toLowerCase() }).lean();
  if (!project) throw new AppError(404, 'PROJECT_NOT_FOUND', 'This project has not been scanned yet.');
  return project;
}

// Sorts the newest scans first and then keeps the first one of every project.
async function findNewestScans() {
  const groups = await Scan.aggregate([
    { $sort: { projectKey: 1, startedAt: -1 } },
    { $group: { _id: '$projectKey', newest: { $first: '$$ROOT' } } },
  ]);
  return groups.map((group) => group.newest);
}

// What a list or a chart needs to know about a scan, without its full report.
const toSummary = ({ _id, status, startedAt, finishedAt, report }) => ({
  id: _id,
  status,
  startedAt,
  finishedAt,
  outcome: report?.outcome ?? null,
  score: report?.score ?? null,
  grade: report?.grade ?? null,
});
