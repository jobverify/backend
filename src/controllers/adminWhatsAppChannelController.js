import { getWhatsAppChannelStatus, saveWhatsAppChannelSettings, saveWhatsAppDigestTemplate } from '../services/whatsappChannelService.js';
import { DEFAULT_WHATSAPP_DIGEST_TEMPLATE, WHATSAPP_DIGEST_POST_LIMIT, WHATSAPP_DIGEST_TEMPLATE_TOKENS,
  getSavedWhatsAppDigestTemplate, previewWhatsAppDigestTemplate } from '../services/whatsappDigest.js';

const handle = operation => async (req, res, next) => {
  res.set('Cache-Control','private, no-store');
  try { res.json({success:true,data:await operation(req)}); }
  catch (error) { next(error); }
};
export const getAdminWhatsAppChannel = handle(()=>getWhatsAppChannelStatus());
export const saveAdminWhatsAppChannel = handle(req=>saveWhatsAppChannelSettings(req.body,req.user._id));
export const getAdminWhatsAppTemplate = handle(async () => ({
  template: await getSavedWhatsAppDigestTemplate(), defaultTemplate: DEFAULT_WHATSAPP_DIGEST_TEMPLATE,
  tokens: WHATSAPP_DIGEST_TEMPLATE_TOKENS, characterLimit: WHATSAPP_DIGEST_POST_LIMIT,
}));
export const saveAdminWhatsAppTemplate = handle(req => saveWhatsAppDigestTemplate(req.body));
export const previewAdminWhatsAppTemplate = handle(req => previewWhatsAppDigestTemplate(req.body ?? {}));
