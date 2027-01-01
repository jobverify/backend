import { Schema, model } from 'mongoose';
import { createBroadcastSettingsSchema } from './TelegramBroadcastSettings.js';
import TelegramChannelSchedule from './TelegramChannelSchedule.js';
import TelegramChannelDelivery from './TelegramChannelDelivery.js';
import { DEFAULT_WHATSAPP_BROADCAST_TEMPLATE } from '../services/whatsappBroadcastTemplate.js';
import { DEFAULT_WHATSAPP_PUBLISHING_SCHEDULE } from '../services/whatsappPublishingSchedule.js';

const settingsSchema = createBroadcastSettingsSchema(['channel'], DEFAULT_WHATSAPP_BROADCAST_TEMPLATE);
settingsSchema.add({
  publishingSchedule: { type: new Schema({
    mode: { type: String, enum: ['interval', 'daily'], required: true },
    intervalMinutes: { type: Number, min: 1, max: 1440 },
    time: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  }, { _id: false }), default: () => ({ ...DEFAULT_WHATSAPP_PUBLISHING_SCHEDULE }) },
  publishingScheduleSetAt: Date,
  scheduledRun: { type: new Schema({
    slot: Date, token: String, revision: Number, expiresAt: Date, startedAt: Date,
  }, { _id: false }), default: undefined },
});
export const WhatsAppBroadcastSettings = model('WhatsAppBroadcastSettings', settingsSchema);
const scheduleSchema = TelegramChannelSchedule.schema.clone();
scheduleSchema.remove('nextPostAt');
scheduleSchema.add({ retryAfterAt: { type: Date, default: null } });
export const WhatsAppChannelSchedule = model('WhatsAppChannelSchedule', scheduleSchema);

const deliverySchema = TelegramChannelDelivery.schema.clone();
// Log resets hide receipts while retaining the unique channel/job key.
deliverySchema.add({ archivedAt: { type: Date, default: null } });
export const WhatsAppChannelDelivery = model('WhatsAppChannelDelivery', deliverySchema);
