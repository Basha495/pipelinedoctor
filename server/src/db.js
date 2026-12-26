import { mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { MongoBinary, MongoMemoryServer } from 'mongodb-memory-server-core';
import mongoose from 'mongoose';

// The MongoDB program. It lives outside this folder, so every copy of the project shares one download.
const MONGO_PROGRAM = {
  version: '7.0.37',
  downloadDir: join(homedir(), '.cache', 'mongodb-binaries'),
};

// Downloads MongoDB (about 600 MB), unless this computer already has it.
export const downloadMongo = () => MongoBinary.getPath(MONGO_PROGRAM);

// Starts a real MongoDB on this computer that keeps its data in `dataDir`.
async function startLocalMongo(dataDir) {
  await mkdir(dataDir, { recursive: true });
  return MongoMemoryServer.create({
    instance: { dbPath: dataDir, storageEngine: 'wiredTiger' },
    binary: MONGO_PROGRAM,
  });
}

// Connects to `uri`, or to a local MongoDB when there is no `uri`.
export async function connectDatabase({ uri, dataDir }) {
  const localMongo = uri ? null : await startLocalMongo(dataDir);

  async function stop() {
    await mongoose.disconnect();
    // Cleaning up would delete the saved data.
    await localMongo?.stop({ doCleanup: false });
  }

  try {
    await mongoose.connect(uri ?? localMongo.getUri('pipelinedoctor'), {
      // A write only counts once it is in the journal on disk. Without this,
      // a write made just before stopping can be lost.
      writeConcern: { w: 1, journal: true },
      serverSelectionTimeoutMS: 10_000,
    });
    // Wait for the unique indexes too: they stop two requests from creating the same thing twice.
    await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  } catch (error) {
    await stop();
    throw error;
  }
  return { stop };
}
