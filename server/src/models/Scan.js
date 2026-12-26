import mongoose from 'mongoose';

const failureSchema = new mongoose.Schema({ code: String, message: String }, { _id: false });

const scanSchema = new mongoose.Schema({
  projectKey: { type: String, required: true },
  fullName: { type: String, required: true },
  status: { type: String, enum: ['running', 'done', 'failed'], default: 'running' },
  stage: { type: String, default: 'Starting' }, // what a running scan is doing now
  startedAt: { type: Date, default: Date.now },
  finishedAt: { type: Date, default: null },
  failure: { type: failureSchema, default: null },
  report: { type: mongoose.Schema.Types.Mixed, default: null }, // made by analysis/report.js
}, { versionKey: false });

// Only one running scan per project. The database checks this itself, so it also holds
// for two requests at the same moment.
scanSchema.index({ projectKey: 1 }, { unique: true, partialFilterExpression: { status: 'running' } });
// Makes it quick to find the newest scans of a project.
scanSchema.index({ projectKey: 1, startedAt: -1 });

export const Scan = mongoose.model('Scan', scanSchema);
