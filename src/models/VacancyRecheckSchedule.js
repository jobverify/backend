import mongoose from 'mongoose';

const lastRun = new mongoose.Schema({
  startedAt: Date,
  finishedAt: Date,
  trigger: { type: String, enum: ['schedule', 'manual'] },
  status: { type: String, enum: ['completed', 'failed'] },
  checked: Number,
  open: Number,
  closed: Number,
  inconclusive: Number,
  failed: Number,
}, { _id: false });

export default mongoose.model('VacancyRecheckSchedule', new mongoose.Schema({
  _id: { type: String, default: 'global' },
  enabled: { type: Boolean, required: true },
  mode: { type: String, enum: ['daily', 'interval'], required: true },
  time: String,
  intervalMinutes: Number,
  revision: { type: Number, default: 0 },
  nextRunAt: { type: Date, required: true },
  requestedAt: Date,
  runStartedAt: Date,
  leaseUntil: { type: Date, default: () => new Date(0) },
  leaseToken: String,
  lastRun,
}, { timestamps: true }));
