import { Schema, model } from 'mongoose';

const item = new Schema({
  jobId: { type: String, required: true },
  attemptId: String,
  reviewToken: String,
  title: { type: String, maxlength: 1000 },
  company: { type: String, maxlength: 500 },
  url: { type: String, maxlength: 8192 },
  generationId: String,
  skipReason: { type: String, maxlength: 500 },
}, { _id: false });
const schema = new Schema({
  _id: { type: String, required: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  requestKey: { type: String, maxlength: 100, required: true },
  requestHash: { type: String, required: true },
  profileRevision: { type: Number, required: true },
  profileSnapshot: { type: Schema.Types.Mixed, required: true },
  authorizedAt: { type: Date, required: true },
  sessionVersion: { type: Number, required: true },
  items: { type: [item], required: true, validate: value => value.length > 0 && value.length <= 10 },
}, { timestamps: true });
schema.index({ user: 1, requestKey: 1 }, { unique: true });
schema.index({ user: 1, createdAt: -1 });
schema.index({ user: 1, 'items.attemptId': 1 });
export default model('AutoApplyBatch', schema);
