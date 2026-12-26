import mongoose from 'mongoose';

// One attempt of one GitHub Actions run, as made by toAttempt() in github/normalize.js.
const buildAttemptSchema = new mongoose.Schema({
  projectKey: { type: String, required: true },
  runId: { type: Number, required: true },
  attempt: { type: Number, required: true },
  workflowId: Number,
  workflowName: String,
  event: String,
  headBranch: String,
  headRepo: String,
  commitSha: String,
  status: String,
  conclusion: String,
  runCreatedAt: Date,
  startedAt: Date,
  endedAt: Date,
  durationMinutes: Number,
  url: String,
}, { versionKey: false });

// The same attempt can't be stored twice.
buildAttemptSchema.index({ projectKey: 1, runId: 1, attempt: 1 }, { unique: true });

export const BuildAttempt = mongoose.model('BuildAttempt', buildAttemptSchema);
