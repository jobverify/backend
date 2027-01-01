import { Schema, model } from 'mongoose';

const part = new Schema({
  text: { type: String, required: true, maxlength: 3500 },
  jobCount: { type: Number, required: true },
  status: { type: String, enum: ['queued','sending','sent','failed','uncertain'], default: 'queued' },
  attempts: { type: Number, default: 0 },
  providerMessageId: { type: String, default: null },
  sentAt: { type: Date, default: null },
  reason: { type: String, default: null },
}, { _id: false });
const schema = new Schema({
  // MongoDB's primary key enforces deduplication even before secondary indexes exist.
  _id: { type: String, required: true },
  channelId: { type: String, required: true, immutable: true },
  date: { type: String, required: true, immutable: true },
  revision: { type: Number, required: true, immutable: true },
  trigger: { type: String, enum: ['manual','schedule'], required: true, immutable: true },
  executor: { type: String, enum: ['server','github-actions'], default: 'github-actions', immutable: true },
  status: { type: String, enum: ['queued','sending','sent','empty','failed','uncertain','skipped'], required: true },
  jobCount: { type: Number, required: true },
  parts: [part],
  nextAttemptAt: { type: Date, default: null },
  reason: { type: String, default: null },
}, { timestamps: true });
schema.index({ createdAt: -1 });
export default model('WhatsAppChannelBatch', schema);
