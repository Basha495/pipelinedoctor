import mongoose from 'mongoose';

const projectSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true }, // the full name in lower case
  fullName: { type: String, required: true },
  defaultBranch: { type: String, required: true },
  url: { type: String, required: true },
}, { versionKey: false });

export const Project = mongoose.model('Project', projectSchema);
