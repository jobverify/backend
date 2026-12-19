import { Schema, model } from 'mongoose';
import { AUTO_APPLY_CONTACT_LIMITS, MAX_SAVED_APPLICATION_ANSWERS } from '../services/autoApplyAnswers.js';

const option = new Schema({ label: { type: String, maxlength: 400 }, value: { type: String, maxlength: 5000 } }, { _id: false });
const answer = new Schema({
  provider: { type: String, enum: ['lever', 'greenhouse'], required: true },
  employer: { type: String, maxlength: 260, default: '' },
  question: { type: String, maxlength: 400, required: true },
  kind: { type: String, enum: ['text', 'email', 'tel', 'url', 'number', 'textarea', 'select', 'radio', 'checkbox'], required: true },
  options: { type: [option], default: [] },
  value: { type: Schema.Types.Mixed, required: true },
}, { _id: false });
const schema = new Schema({
  _id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  details: { type: new Schema(Object.fromEntries(Object.entries(AUTO_APPLY_CONTACT_LIMITS).map(([key, maxlength]) => [key, { type: String, maxlength, default: '' }])), { _id: false }), required: true },
  savedAnswers: { type: [answer], default: [], validate: value => value.length <= MAX_SAVED_APPLICATION_ANSWERS },
  revision: { type: Number, min: 0, default: 0 },
  confirmedAt: { type: Date, default: null },
  authorizationFence: { type: Number, default: 0 },
}, { timestamps: true });
export default model('AutoApplyProfile', schema);
