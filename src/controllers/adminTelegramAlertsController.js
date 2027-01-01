import { listBroadcastSettings, saveBroadcastSettings, clearBroadcastQueue, clearBroadcastHistory, getBroadcastLogs } from '../services/telegramBroadcastSettingsService.js';
import { BROADCAST_TOKENS, DEFAULT_BROADCAST_TEMPLATE, previewBroadcastTemplate } from '../services/telegramBroadcastTemplate.js';
import { isTelegramDeliveryEnabled } from '../services/telegramProvider.js';

const handle = operation => async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  try { res.json({ success: true, data: await operation(req) }); }
  catch (error) {
    if ([400, 409].includes(error?.status)) return res.status(error.status).json({ success: false, message: error.message });
    return next(error);
  }
};
export const getAdminTelegramAlerts = handle(async () => ({ destinations: await listBroadcastSettings(),
  tokens: BROADCAST_TOKENS, defaultTemplate: DEFAULT_BROADCAST_TEMPLATE,
  botReady: isTelegramDeliveryEnabled() && Boolean(process.env.TELEGRAM_BOT_TOKEN) }));

export const saveAdminTelegramAlerts = handle(req => saveBroadcastSettings(req.params.destination, req.body, req.user._id));

export const previewAdminTelegramAlert = handle(req => previewBroadcastTemplate(req.body ?? {}));

export const getAdminTelegramAlertLogs = handle(req => getBroadcastLogs(req.query.destination));

export const clearAdminTelegramAlertQueue = handle(req => clearBroadcastQueue(req.params.destination, req.user._id));

export const clearAdminTelegramAlertHistory = handle(req => clearBroadcastHistory(req.params.destination, req.user._id));
