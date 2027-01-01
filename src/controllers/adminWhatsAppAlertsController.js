import { BROADCAST_TOKENS, previewBroadcastTemplate } from '../services/telegramBroadcastTemplate.js';
import { configuredWhatsAppChannel, whatsAppBroadcastSettings } from '../services/whatsappBroadcastService.js';
import { DEFAULT_WHATSAPP_BROADCAST_TEMPLATE, renderWhatsAppBroadcastTemplate } from '../services/whatsappBroadcastTemplate.js';

const handle = operation => async (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  try { res.json({ success: true, data: await operation(req) }); }
  catch (error) { next(error); }
};

export const getAdminWhatsAppAlerts = handle(async () => ({
  destinations: await whatsAppBroadcastSettings.listBroadcastSettings(),
  tokens: BROADCAST_TOKENS,
  defaultTemplate: DEFAULT_WHATSAPP_BROADCAST_TEMPLATE,
  botReady: Boolean(configuredWhatsAppChannel()),
}));
export const saveAdminWhatsAppAlerts = handle(req => whatsAppBroadcastSettings.saveBroadcastSettings(req.params.destination, req.body, req.user._id));
export const previewAdminWhatsAppAlert = handle(req => previewBroadcastTemplate(req.body ?? {}, renderWhatsAppBroadcastTemplate));
export const getAdminWhatsAppAlertLogs = handle(req => whatsAppBroadcastSettings.getBroadcastLogs(req.query.destination));
export const clearAdminWhatsAppAlertQueue = handle(req => whatsAppBroadcastSettings.clearBroadcastQueue(req.params.destination, req.user._id));
export const clearAdminWhatsAppAlertHistory = handle(req => whatsAppBroadcastSettings.clearBroadcastHistory(req.params.destination, req.user._id));
