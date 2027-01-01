import TelegramBroadcastSettings from '../models/TelegramBroadcastSettings.js';
import TelegramChannelDelivery from '../models/TelegramChannelDelivery.js';
import TelegramChannelSchedule from '../models/TelegramChannelSchedule.js';
import { getTelegramProvider, isTelegramDeliveryEnabled } from './telegramProvider.js';
import { getActiveBroadcastSettings } from './telegramBroadcastSettingsService.js';
import { renderBroadcastTemplate } from './telegramBroadcastTemplate.js';
import { createChannelBroadcastService } from './channelBroadcastDelivery.js';

export { nextChannelPostAt } from './channelBroadcastDelivery.js';

const { stageDeliveries, recoverDeliveries } = createChannelBroadcastService({
  Settings: TelegramBroadcastSettings, Schedule: TelegramChannelSchedule, Delivery: TelegramChannelDelivery,
  getActiveBroadcastSettings, renderTemplate: renderBroadcastTemplate,
});

export const stageTelegramChannelDeliveries = stageDeliveries;

export async function recoverTelegramChannelAlerts({ provider = getTelegramProvider() } = {}) {
  if (!isTelegramDeliveryEnabled()) return;
  return recoverDeliveries({
    send: ({ chatId, body, signal }) => provider.sendTextMessage({ chatId, body, signal }),
    isDefinitiveRejection: error => [400, 401, 403, 404, 429].includes(error?.statusCode),
  });
}
