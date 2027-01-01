import { APIError } from '../middleware/errorHandler.js';
import { WhatsAppBroadcastSettings, WhatsAppChannelDelivery, WhatsAppChannelSchedule } from '../models/WhatsAppBroadcast.js';
import { createBroadcastSettingsService } from './channelBroadcastSettings.js';
import { createChannelBroadcastService } from './channelBroadcastDelivery.js';
import { createGowaProvider } from './gowaProvider.js';
import { isWhatsAppChannelId } from './whatsappDigest.js';
import { validateWhatsAppPublishingSchedule } from './whatsappPublishingSchedule.js';
import { DEFAULT_WHATSAPP_BROADCAST_TEMPLATE, renderWhatsAppBroadcastTemplate,
  validateWhatsAppBroadcastTemplate } from './whatsappBroadcastTemplate.js';

export const configuredWhatsAppChannel = (env = process.env) =>
  isWhatsAppChannelId(env.WHATSAPP_CHANNEL_ID) ? env.WHATSAPP_CHANNEL_ID : '';

function validateChatId(_id, value, enabled) {
  const channelId = configuredWhatsAppChannel();
  if (value !== undefined && (typeof value !== 'string' || !['', channelId].includes(value.trim()))) {
    throw new APIError(400, 'The WhatsApp Channel is configured on the server.');
  }
  if (enabled && !channelId) {
    throw new APIError(409, 'Configure the WhatsApp Channel on the server before enabling alerts.');
  }
  return channelId || undefined;
}

const models = { Settings: WhatsAppBroadcastSettings, Schedule: WhatsAppChannelSchedule, Delivery: WhatsAppChannelDelivery };
export const whatsAppBroadcastSettings = createBroadcastSettingsService({
  ...models, platform: 'WhatsApp', destinationIds: ['channel'],
  defaultChatId: () => configuredWhatsAppChannel(), defaultPostingWindows: [],
  defaultTemplate: DEFAULT_WHATSAPP_BROADCAST_TEMPLATE, validateChatId, validateTemplate: validateWhatsAppBroadcastTemplate,
  validatePublishingSchedule: validateWhatsAppPublishingSchedule,
  retainClearedReceipts: true,
});

const { stageDeliveries, recoverDeliveries } = createChannelBroadcastService({
  ...models, getActiveBroadcastSettings: whatsAppBroadcastSettings.getActiveBroadcastSettings,
  renderTemplate: renderWhatsAppBroadcastTemplate, usePostingIntervals: false,
});
export const stageWhatsAppChannelDeliveries = stageDeliveries;

export async function recoverWhatsAppChannelAlerts({ env = process.env, provider, revision } = {}) {
  const channelId = configuredWhatsAppChannel(env);
  if (env.WHATSAPP_CHANNEL_PUBLISH_ENABLED !== 'true' || !channelId) return 'idle';
  const gowa = provider ?? createGowaProvider(env);
  if (!gowa) return 'idle';
  const [outcome] = await recoverDeliveries({
    accepts: config => config.chatId === channelId && (revision === undefined || config.revision === revision),
    prepare: async () => {
      if ((await gowa.getConnection()).status !== 'WORKING') {
        throw new APIError(503, 'The paired GOWA device is not connected.');
      }
      await gowa.assertChannel(channelId);
    },
    send: ({ body, jobId }) => gowa.sendText({ channelId, text: body, idempotencyKey: `jobverify:whatsapp:${channelId}:${jobId}` }),
    isDefinitiveRejection: error => error?.definitive === true && error.httpStatus !== 409,
  });
  return outcome ?? 'idle';
}
