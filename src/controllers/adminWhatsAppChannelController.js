import { APIError } from '../middleware/errorHandler.js';
import { getWhatsAppChannelStatus, saveWhatsAppChannelSettings, publishWhatsAppChannelNow } from '../services/whatsappChannelService.js';

const handle = operation => async (req, res, next) => {
  res.set('Cache-Control','private, no-store');
  try { res.json({success:true,data:await operation(req)}); }
  catch (error) { next(error); }
};
export const getAdminWhatsAppChannel = handle(()=>getWhatsAppChannelStatus());
export const saveAdminWhatsAppChannel = handle(req=>saveWhatsAppChannelSettings(req.body,req.user._id));
export const publishAdminWhatsAppChannel = handle(req=>{
  if (!req.body || Array.isArray(req.body) || typeof req.body !== 'object' || Object.keys(req.body).length) {
    throw new APIError(400,"Publish today's digest using the saved Channel settings.");
  }
  return publishWhatsAppChannelNow();
});
