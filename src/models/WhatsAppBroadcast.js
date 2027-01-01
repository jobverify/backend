import { model } from 'mongoose';
import { createBroadcastSettingsSchema } from './TelegramBroadcastSettings.js';
import TelegramChannelSchedule from './TelegramChannelSchedule.js';
import TelegramChannelDelivery from './TelegramChannelDelivery.js';
import { DEFAULT_WHATSAPP_BROADCAST_TEMPLATE } from '../services/whatsappBroadcastTemplate.js';

export const WhatsAppBroadcastSettings = model('WhatsAppBroadcastSettings',
  createBroadcastSettingsSchema(['channel'], DEFAULT_WHATSAPP_BROADCAST_TEMPLATE));
export const WhatsAppChannelSchedule = model('WhatsAppChannelSchedule', TelegramChannelSchedule.schema.clone());

const deliverySchema = TelegramChannelDelivery.schema.clone();
// Log resets hide receipts while retaining the unique channel/job key.
deliverySchema.add({ archivedAt: { type: Date, default: null } });
export const WhatsAppChannelDelivery = model('WhatsAppChannelDelivery', deliverySchema);
