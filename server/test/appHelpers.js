// Shared setup for tests that need the whole app and a real, empty MongoDB.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach } from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDatabase } from '../src/db.js';
import { createScanService } from '../src/scans/scanService.js';

// Gives a test file its own database. Call it once, at the top of the file.
export function useTestDatabase() {
  let dataDir;
  let database;
  before(async () => {
    dataDir = await mkdtemp(join(tmpdir(), 'pipelinedoctor-'));
    database = await connectDatabase({ dataDir });
  });
  beforeEach(() => Promise.all(Object.values(mongoose.models).map((model) => model.deleteMany({}))));
  after(async () => {
    // Stop first: Windows can't delete files that MongoDB still has open.
    await database?.stop();
    await rm(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
}

// Builds the app with a pretend GitHub. `finished()` waits until every scan it started is over.
export function startApp(github) {
  const service = createScanService({ github, tryAgainMs: 1 });
  const scans = [];
  const scanService = {
    ...service,
    async start(text) {
      const scan = await service.start(text);
      scans.push(scan.finished);
      return scan;
    },
  };
  return { app: createApp({ scanService }), finished: () => Promise.all(scans) };
}

export const postScan = (app, project) => request(app).post('/api/scans').send({ project });
