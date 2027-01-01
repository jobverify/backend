import '../loadEnv.js';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { APIError } from '../src/middleware/errorHandler.js';
import { WhatsAppBroadcastSettings } from '../src/models/WhatsAppBroadcast.js';
import { createGowaProvider } from '../src/services/gowaProvider.js';
import { configuredWhatsAppChannel, recoverWhatsAppChannelAlerts, whatsAppBroadcastSettings } from '../src/services/whatsappBroadcastService.js';
import { claimScheduledWhatsAppAlert, finishScheduledWhatsAppAlert, isWhatsAppDispatchToken } from '../src/services/whatsappAlertScheduler.js';
import { assertSecureMongoConnection } from '../src/utils/mongoConnectionPolicy.js';
import { configureMongoDns } from '../src/utils/mongoDns.js';
import { runGowaCommand } from './whatsapp-channel-gowa.js';

function validateRun(mode, env) {
  if (!['preview', 'publish'].includes(mode)) throw new APIError(400, 'Choose preview or publish.');
  const channelId = configuredWhatsAppChannel(env);
  if (!channelId) throw new APIError(400, 'Configure WHATSAPP_CHANNEL_ID with the allowed Channel destination.');
  if (mode === 'publish' && env.WHATSAPP_CHANNEL_PUBLISH_ENABLED !== 'true') {
    throw new APIError(409, 'Enable WHATSAPP_CHANNEL_PUBLISH_ENABLED before publishing.');
  }
  return channelId;
}

export async function runWhatsAppAlertQueue({ mode = 'preview', env = process.env, dispatchToken, provider, runGowa = runGowaCommand } = {}) {
  const channelId = validateRun(mode, env);
  const saved = await WhatsAppBroadcastSettings.findById('channel').select('enabled chatId').lean();
  if (saved?.enabled && saved.chatId !== channelId) {
    throw new APIError(409, 'The saved WhatsApp Channel differs from the Actions allowlist.');
  }
  if (mode === 'preview') {
    const [config] = await whatsAppBroadcastSettings.listBroadcastSettings();
    return { mode, status: 'preview', enabled: config.enabled,
      queued: config.stats.queued, nextEligibleAt: config.stats.nextPostAt };
  }
  if (!saved?.enabled) return { mode, status: 'paused' };
  if (!isWhatsAppDispatchToken(dispatchToken)) throw new APIError(400, 'Publishing requires a dispatch from the backend scheduler.');
  const revision = await claimScheduledWhatsAppAlert(dispatchToken, channelId);
  if (revision === null) return { mode, status: 'idle' };

  let started = false;
  try {
    const gowa = provider ?? createGowaProvider(env);
    if (!gowa) throw new APIError(503, 'Configure the paired GOWA device in GitHub Actions.');
    const status = await recoverWhatsAppChannelAlerts({ env, revision, provider: {
      ...gowa,
      // The queue reaches this step only after it has found one due, eligible job.
      async getConnection() {
        await runGowa('start', { env });
        started = true;
        await runGowa('check', { env, provider: gowa });
        return { status: 'WORKING' };
      },
    } });
    return { mode, status };
  } finally {
    try { if (started) await runGowa('stop', { env }); }
    finally { await finishScheduledWhatsAppAlert(dispatchToken); }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    const mode = process.argv[2] ?? 'preview';
    if (process.argv.length > 3) throw new APIError(400, 'Supply only preview or publish.');
    const env = process.env;
    validateRun(mode, env);
    if (!env.MONGO_URI) throw new APIError(503, 'Configure the Jobverify MONGO_URI secret.');
    assertSecureMongoConnection(env.MONGO_URI);
    configureMongoDns();
    await mongoose.connect(env.MONGO_URI, { autoCreate: false, autoIndex: false, serverSelectionTimeoutMS: 15_000 });
    const result = await runWhatsAppAlertQueue({ mode, env, dispatchToken: env.WHATSAPP_ALERT_DISPATCH_TOKEN });
    console.log(JSON.stringify(result));
    if (['retry_queued', 'uncertain'].includes(result.status)) process.exitCode = 1;
  } catch (error) {
    console.error(error instanceof APIError ? error.message : 'WhatsApp alert run failed. Check pairing, database access, and delivery logs.');
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
