import { randomUUID } from 'node:crypto';
import { APIError } from '../middleware/errorHandler.js';
import { WhatsAppBroadcastSettings, WhatsAppChannelDelivery, WhatsAppChannelSchedule } from '../models/WhatsAppBroadcast.js';
import { githubRequest } from '../pipeline/github.js';
import { channelScheduleAvailable } from './channelBroadcastDelivery.js';
import { canProcessClassifiedJobAlerts } from './jobAlertClassificationGate.js';
import { isBroadcastWindowOpen } from './telegramBroadcastWindow.js';
import { configuredWhatsAppChannel } from './whatsappBroadcastService.js';
import { whatsAppPublishingTime } from './whatsappPublishingSchedule.js';

const WORKFLOW = '/actions/workflows/whatsapp-channel-alerts.yml/dispatches';
const RUN_TIMEOUT_MS = 10 * 60_000;
const SETTINGS_ID = 'channel';
const claimedRun = token => ({ _id: SETTINGS_ID, 'scheduledRun.token': token });

export const whatsAppAlertSchedulerEnabled = (env = process.env) => env.WHATSAPP_CHANNEL_ACTIONS_ENABLED === 'true';
export const isWhatsAppDispatchToken = token => typeof token === 'string'
  && /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(token);

export async function dispatchScheduledWhatsAppAlert({ env = process.env, now = Date.now(), request = githubRequest } = {}) {
  if (!whatsAppAlertSchedulerEnabled(env)) return null;
  const channelId = configuredWhatsAppChannel(env);
  if (!channelId) return null;
  const config = await WhatsAppBroadcastSettings.findOne({ _id: SETTINGS_ID, enabled: true, chatId: channelId }).lean();
  if (!config) return null;
  const at = new Date(now);
  const { slot } = whatsAppPublishingTime(config, now);
  if (!slot || now - slot.getTime() >= 60_000 || !isBroadcastWindowOpen(at, config)) return null;
  if (config.scheduledRun?.slot >= slot
    || (config.scheduledRun?.revision === config.revision && config.scheduledRun.expiresAt > at)) return null;
  if (!await canProcessClassifiedJobAlerts()) return null;

  const [due, hasWork] = await Promise.all([
    WhatsAppChannelSchedule.exists({ _id: channelId, ...channelScheduleAvailable(at, { usePostingIntervals: false }) }),
    WhatsAppChannelDelivery.exists({ channel: channelId, $or: [
      { status: 'sending' }, { status: 'queued', retryAt: null }, { status: 'queued', retryAt: { $lte: at } },
    ] }),
  ]);
  if (!due || !hasWork) return null;

  const repo = env.GITHUB_REPO || 'jobverify/backend';
  const repository = await request(repo, '', { token: env.GITHUB_PAT });
  if (!repository?.default_branch) throw new APIError(502, 'GitHub did not provide the WhatsApp workflow branch.');
  const token = randomUUID();
  // Fence the slot and settings revision before issuing the external dispatch.
  const saved = await WhatsAppBroadcastSettings.updateOne({ _id: SETTINGS_ID, enabled: true, chatId: channelId, revision: config.revision,
    $and: [
      { $or: [{ 'scheduledRun.slot': null }, { 'scheduledRun.slot': { $lt: slot } }] },
      { $or: [{ 'scheduledRun.expiresAt': null }, { 'scheduledRun.expiresAt': { $lte: at } },
        { 'scheduledRun.revision': { $ne: config.revision } }] },
    ],
  }, { $set: { scheduledRun: { slot, token, revision: config.revision, expiresAt: new Date(now + RUN_TIMEOUT_MS), startedAt: null } } },
  { timestamps: false });
  if (!saved.matchedCount) return null;
  // An ambiguous response can mean GitHub accepted the run. Keep its token so
  // a retry cannot create a second dispatch for the same occurrence.
  await request(repo, WORKFLOW, { token: env.GITHUB_PAT, method: 'POST',
    body: { ref: repository.default_branch, inputs: { dispatch_token: token } } });
  return { slot };
}

export async function claimScheduledWhatsAppAlert(token, channelId, now = new Date()) {
  if (!isWhatsAppDispatchToken(token)) return null;
  const config = await WhatsAppBroadcastSettings.findOneAndUpdate({ ...claimedRun(token), enabled: true, chatId: channelId,
    'scheduledRun.startedAt': null, 'scheduledRun.expiresAt': { $gt: now },
    $expr: { $eq: ['$revision', '$scheduledRun.revision'] },
  }, { $set: { 'scheduledRun.startedAt': now, 'scheduledRun.expiresAt': new Date(now.getTime() + RUN_TIMEOUT_MS) } },
  { timestamps: false, new: true }).select('revision').lean();
  return config?.revision ?? null;
}

export async function finishScheduledWhatsAppAlert(token) {
  await WhatsAppBroadcastSettings.updateOne(claimedRun(token),
    { $set: { 'scheduledRun.expiresAt': new Date() } }, { timestamps: false });
}
