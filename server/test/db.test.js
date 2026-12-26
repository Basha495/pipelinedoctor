import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import mongoose from 'mongoose';
import { connectDatabase } from '../src/db.js';

// Runs a test with its own empty data folder and a way to start the database.
async function withDatabase(run) {
  const dataDir = await mkdtemp(join(tmpdir(), 'pipelinedoctor-'));
  let database;
  try {
    await run(async () => {
      database = await connectDatabase({ dataDir });
      return database;
    });
  } finally {
    // Stop first: Windows can't delete files that MongoDB still has open.
    await database?.stop();
    await rm(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

test('keeps a document written just before stopping', () =>
  withDatabase(async (start) => {
    const first = await start();
    await mongoose.connection.collection('notes').insertOne({ text: 'last write' });
    await first.stop();

    await start();
    const saved = await mongoose.connection.collection('notes').findOne({ text: 'last write' });
    assert.ok(saved, 'the document should still be there after a restart');
  }));

test('every write waits for the journal', () =>
  withDatabase(async (start) => {
    await start();
    const { w, journal } = mongoose.connection.getClient().options.writeConcern;
    assert.deepEqual({ w, journal }, { w: 1, journal: true });
  }));

test('is ready only when the unique indexes exist', () =>
  withDatabase(async (start) => {
    const Ticket = mongoose.model('Ticket', new mongoose.Schema({ number: { type: Number, unique: true } }));
    await start();
    const indexes = await Ticket.collection.indexes();
    assert.ok(indexes.some((index) => index.unique && index.key.number === 1));
  }));
