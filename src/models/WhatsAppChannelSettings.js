import { Schema, model } from 'mongoose';

const schema = new Schema({
  _id: { type: String, default: 'global' },
  channelId: { type: String, default: '' },
  limit: { type: Number, default: 20 },
  template: { type: String, default: null },
  revision: { type: Number, default: 1 },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  claimToken: { type: String, default: null },
  claimExpiresAt: { type: Date, default: null },
  dispatchRevision: { type: Number, default: 0 },
}, { timestamps: true });
export default model('WhatsAppChannelSettings', schema);
