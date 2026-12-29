import Settings from '../models/WhatsAppChannelSettings.js';
import Batch from '../models/WhatsAppChannelBatch.js';
import { APIError } from '../middleware/errorHandler.js';
import { createGowaProvider } from './gowaProvider.js';
import { isWhatsAppChannelId } from './wahaProvider.js';
import { getWhatsAppDigest } from './whatsappDigest.js';
import { publishWhatsAppChannelNow, whatsAppDigestSlot } from './whatsappChannelService.js';

export function readWhatsAppChannelActionsConfig(env = process.env, args = []) {
  const mode = args[0] || env.WHATSAPP_CHANNEL_MODE || 'preview';
  if (args.length > 1 || !['preview', 'publish'].includes(mode)) throw new APIError(400, 'Use preview or publish; no recipient, text, date or force arguments are accepted.');
  const channelId = env.WHATSAPP_CHANNEL_ID;
  if (!isWhatsAppChannelId(channelId)) throw new APIError(400, 'Configure WHATSAPP_CHANNEL_ID with the allowed WhatsApp Channel destination.');
  const publishEnabled = env.WHATSAPP_CHANNEL_PUBLISH_ENABLED === 'true';
  if (mode === 'publish' && !publishEnabled) throw new APIError(409, 'Explicitly enable WHATSAPP_CHANNEL_PUBLISH_ENABLED before publishing.');
  return { mode, channelId, publishEnabled };
}

function checkSettings(cfg, channelId) {
  if (cfg?.enabled) throw new APIError(409, 'Disable the server scheduler before using Actions.');
  if (cfg?.channelId && cfg.channelId !== channelId) throw new APIError(409, 'The saved Channel destination differs from the Actions allowlist.');
}

function summary(mode, row) {
  return { mode, date: row.date, status: row.status, jobCount: row.jobCount, postCount: row.postCount,
    sentCount: row.sentCount, ...(row.reason ? { reason: row.reason } : {}), ...(row.nextAttemptAt ? { nextAttemptAt: row.nextAttemptAt } : {}) };
}

export async function runWhatsAppChannelActions({ mode = 'preview', channelId, publishEnabled = false,
  provider = createGowaProvider(), now = () => new Date(), digest = getWhatsAppDigest } = {}) {
  if (!['preview', 'publish'].includes(mode) || !isWhatsAppChannelId(channelId)) throw new APIError(400, 'Choose preview/publish and an allowed WhatsApp Channel.');
  if (mode === 'publish' && !publishEnabled) throw new APIError(409, 'Explicitly enable publishing before sending.');
  if (!provider) throw new APIError(503, 'Configure GOWA and pair the device before running this workflow.');
  const start = now();
  const { date } = whatsAppDigestSlot(start, '18:00');
  const guard = () => {
    const current = now();
    if (whatsAppDigestSlot(current, '18:00').date !== date) throw new APIError(409, 'IST midnight passed; this run stopped. Review today before running again.');
    if (current.getTime() - start.getTime() >= 180_000) throw new APIError(409, 'The batch time budget expired. Review delivery history before continuing queued parts.');
    return current;
  };
  const cfg = await Settings.findById('global').lean();
  checkSettings(cfg, channelId);
  if ((await provider.getConnection()).status !== 'WORKING') throw new APIError(503, 'The GOWA device is not ready. Complete pairing or reconnect locally first.');
  await provider.assertChannel(channelId);
  guard();
  if (mode === 'preview') {
    const row = await Batch.findById(`${channelId}:${date}`).lean();
    const data = row || await digest({ date, limit: String(cfg?.limit || 20) }, guard());
    guard();
    return { mode, date, status: 'preview', jobCount: row ? row.jobCount : data.jobs.length,
      postCount: row ? row.parts.length : data.posts.length, sentCount: row ? row.parts.filter(p => p.status === 'sent').length : 0,
      receiptStatus: row?.status || null };
  }
  let previousSent = -1;
  for (let part = 0; part < 50; part++) {
    const current = guard();
    const row = await publishWhatsAppChannelNow({ provider, now: current, digest, expectedChannelId: channelId, beforeSend: guard });
    if (!row) throw new APIError(409, 'Publishing is in progress or settings changed. Refresh delivery history.');
    if (row.status !== 'queued' || row.nextAttemptAt) return summary(mode, row);
    if (row.sentCount <= previousSent) throw new APIError(409, 'Publishing made no progress. Review the saved batch before continuing.');
    previousSent = row.sentCount;
  }
  throw new APIError(409, 'The bounded batch ended. Review delivery history before continuing queued parts.');
}
