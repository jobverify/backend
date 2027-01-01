import TelegramBroadcastSettings from '../models/TelegramBroadcastSettings.js';
import TelegramChannelSchedule from '../models/TelegramChannelSchedule.js';
import TelegramChannelDelivery from '../models/TelegramChannelDelivery.js';
import { DEFAULT_BROADCAST_TEMPLATE, validateBroadcastTemplate } from './telegramBroadcastTemplate.js';
import { createBroadcastSettingsService } from './channelBroadcastSettings.js';

export const BROADCAST_DESTINATIONS = ['channel', 'group'];
export { jobMatchesBroadcastFilters } from './channelBroadcastSettings.js';

function validateChatId(id, value, enabled) {
  const invalid = () => Object.assign(new Error('Provide a valid Telegram chat ID or @username.'), { status: 400 });
  if (typeof value !== 'string' || value.length > 64) throw invalid();
  const chatId = value.trim().toLowerCase();
  const validChat = id === 'group' ? /^(@[a-z0-9_]{5,32}|-[1-9]\d*)$/ : /^(@[a-z0-9_]{5,32}|-100\d+)$/;
  if ((chatId || enabled) && !validChat.test(chatId)) throw invalid();
  return chatId;
}

export const { getActiveBroadcastSettings, listBroadcastSettings, validateBroadcastSettings,
  saveBroadcastSettings, clearBroadcastQueue, clearBroadcastHistory, getBroadcastLogs } = createBroadcastSettingsService({
  platform: 'Telegram', destinationIds: BROADCAST_DESTINATIONS,
  Settings: TelegramBroadcastSettings, Schedule: TelegramChannelSchedule, Delivery: TelegramChannelDelivery,
  defaultChatId: id => id === 'channel' ? '@jobverifychannel' : '@jobverifygroup',
  defaultTemplate: DEFAULT_BROADCAST_TEMPLATE, validateChatId, validateTemplate: validateBroadcastTemplate,
});
