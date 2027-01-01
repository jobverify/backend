import { APIError } from '../middleware/errorHandler.js';
import { WhatsAppBroadcastSettings, WhatsAppChannelDelivery, WhatsAppChannelSchedule } from '../models/WhatsAppBroadcast.js';
import { createBroadcastSettingsService } from './channelBroadcastSettings.js';
import { createChannelBroadcastService } from './channelBroadcastDelivery.js';
import { createGowaProvider } from './gowaProvider.js';
import { isWhatsAppChannelId } from './whatsappDigest.js';
import { DEFAULT_WHATSAPP_BROADCAST_TEMPLATE, renderWhatsAppBroadcastTemplate,
  validateWhatsAppBroadcastTemplate } from './whatsappBroadcastTemplate.js';

const allowedChannel = env => isWhatsAppChannelId(env.WHATSAPP_CHANNEL_ID) ? env.WHATSAPP_CHANNEL_ID : '';

function validateChatId(_id, value, enabled) {
  const chatId = typeof value === 'string' ? value.trim() : null;
  if (chatId === null || ((chatId || enabled) && !isWhatsAppChannelId(chatId))) {
    throw new APIError(400, 'Provide the numeric WhatsApp Channel ID ending in @newsletter.');
  }
  if (enabled && chatId !== allowedChannel(process.env)) {
    throw new APIError(400, 'Use the Channel ID configured for GOWA on the server.');
  }
  return chatId;
}

const models = { Settings: WhatsAppBroadcastSettings, Schedule: WhatsAppChannelSchedule, Delivery: WhatsAppChannelDelivery };
export const whatsAppBroadcastSettings = createBroadcastSettingsService({
  ...models, platform: 'WhatsApp', destinationIds: ['channel'],
  defaultChatId: () => allowedChannel(process.env), defaultPostingWindows: [],
  defaultTemplate: DEFAULT_WHATSAPP_BROADCAST_TEMPLATE, validateChatId, validateTemplate: validateWhatsAppBroadcastTemplate,
  retainClearedReceipts: true,
});

const { stageDeliveries, recoverDeliveries } = createChannelBroadcastService({
  ...models, getActiveBroadcastSettings: whatsAppBroadcastSettings.getActiveBroadcastSettings,
  renderTemplate: renderWhatsAppBroadcastTemplate,
});
export const stageWhatsAppChannelDeliveries = stageDeliveries;

export function isWhatsAppBroadcastConfigured(env = process.env) {
  if (env.WHATSAPP_CHANNEL_PUBLISH_ENABLED !== 'true' || !allowedChannel(env)) return false;
  try { return Boolean(createGowaProvider(env)); }
  catch { return false; }
}

export async function recoverWhatsAppChannelAlerts({ env = process.env, provider } = {}) {
  const channelId = allowedChannel(env);
  if (env.WHATSAPP_CHANNEL_PUBLISH_ENABLED !== 'true' || !channelId) return;
  const gowa = provider ?? createGowaProvider(env);
  if (!gowa) return;
  return recoverDeliveries({
    accepts: config => config.chatId === channelId,
    prepare: async () => {
      if ((await gowa.getConnection()).status !== 'WORKING') {
        throw new APIError(503, 'The paired GOWA device is not connected.');
      }
      await gowa.assertChannel(channelId);
    },
    send: ({ body, jobId }) => gowa.sendText({ channelId, text: body, idempotencyKey: `jobverify:whatsapp:${channelId}:${jobId}` }),
    isDefinitiveRejection: error => error?.definitive === true && error.httpStatus !== 409,
  });
}
