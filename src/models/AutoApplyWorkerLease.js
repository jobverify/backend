import { Schema, model } from 'mongoose';

const schema = new Schema({
  _id: { type: String, required: true },
  token: { type: String, required: true },
  until: { type: Date, required: true },
}, { versionKey: false });
export default model('AutoApplyWorkerLease', schema);
