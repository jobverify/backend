import { Schema, model } from 'mongoose';

const schema = new Schema({
  _id: { type: String, default: 'global' },
  enabled: { type: Boolean, default: false },
  channelId: { type: String, default: '' },
  time: { type: String, default: '18:00' },
  limit: { type: Number, default: 20 },
  revision: { type: Number, default: 1 },
  effectiveFrom: { type: Date, default: Date.now },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  claimToken: { type: String, default: null },
  claimExpiresAt: { type: Date, default: null },
  dispatchRevision: { type: Number, default: 0 },
}, { timestamps: true });
export default model('WhatsAppChannelSettings', schema);
