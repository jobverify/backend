import { renderBroadcastTemplate, validateBroadcastTemplate } from './telegramBroadcastTemplate.js';
import { WHATSAPP_DIGEST_POST_LIMIT } from './whatsappDigest.js';

export const DEFAULT_WHATSAPP_BROADCAST_TEMPLATE = [
  '📌 {company} is hiring {title}', '',
  '🎓 Batch :- {batch}', '⚙️ Type :- {jobType}', '📍 Location :- {location}', '', '👔 Job link', '{jobUrl}', '',
  'Follow Jobverify 📈 channel for more jobs', 'https://www.whatsapp.com/channel/0029Vb7yGm1HFxOu1qLPXJ3M',
].join('\n');

const messageFormat = { platform: 'WhatsApp', renderedLimit: WHATSAPP_DIGEST_POST_LIMIT };
export const validateWhatsAppBroadcastTemplate = template => validateBroadcastTemplate(template, messageFormat);
export const renderWhatsAppBroadcastTemplate = (template, job) => renderBroadcastTemplate(template, job, messageFormat);
