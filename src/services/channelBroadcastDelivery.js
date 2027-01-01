import { randomInt, randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import Job from '../models/Job.js';
import { jobMatchesBroadcastFilters } from './channelBroadcastSettings.js';
import { isAggregateHiringSignalJob } from '../utils/jobListingEvidence.js';
import { applicationRetryAt, isApplicationPromotionEligible } from '../utils/applicationAvailability.js';
import { isBroadcastWindowOpen, nextBroadcastWindowAt } from './telegramBroadcastWindow.js';
import { canProcessClassifiedJobAlerts } from './jobAlertClassificationGate.js';

const LEASE_MS = 5 * 60_000;
export const nextChannelPostAt = (now = new Date(), choose = randomInt, settings = {}) => {
  const { minIntervalMinutes = 20, maxIntervalMinutes = 30 } = settings;
  return nextBroadcastWindowAt(new Date(now.getTime()
    + choose(minIntervalMinutes * 60_000, maxIntervalMinutes * 60_000 + 1)), settings);
};

export function channelScheduleAvailable(at, { usePostingIntervals = true } = {}) {
  const leaseAvailable = { $or: [{ claimToken: null }, { claimExpiresAt: { $lte: at } }] };
  if (usePostingIntervals) return { ...leaseAvailable, nextPostAt: { $lte: at } };
  return { $and: [leaseAvailable, { $or: [{ retryAfterAt: null }, { retryAfterAt: { $lte: at } }] }] };
}

const currentSettings = cfg => ({ _id: cfg.id, enabled: true, chatId: cfg.chatId, revision: cfg.revision });
const matches = (job, cfg) => job && job.status === 'active' && !isAggregateHiringSignalJob(job)
  && isApplicationPromotionEligible(job)
  && jobMatchesBroadcastFilters(job, cfg);

export function createChannelBroadcastService({ Settings, Schedule, Delivery, getActiveBroadcastSettings, renderTemplate,
  usePostingIntervals = true }) {
  const nextAfterPost = (now, cfg) => usePostingIntervals ? nextChannelPostAt(now, randomInt, cfg) : null;
  const nextQueueCheck = () => usePostingIntervals ? new Date(Date.now() + 60_000) : null;
  async function destinations(session) {
    const unique = new Map();
    for (const cfg of await getActiveBroadcastSettings({ session })) {
      if (Number.isInteger(cfg.revision) && cfg.revision >= 1 && !unique.has(cfg.chatId)) unique.set(cfg.chatId, cfg);
    }
    return [...unique.values()];
  }

  async function stageDeliveries(jobs = [], { session: outerSession } = {}) {
    if (!jobs.length) return;
    const stageTarget = async (cfg, session) => {
      const selected = jobs.filter(job => matches(job, cfg));
      if (!selected.length) return;
      // A settings save and publication fanout must serialize on the same record.
      const allowed = await Settings.updateOne(currentSettings(cfg),
        { $inc: { dispatchRevision: 1 } }, { session });
      if (!allowed.matchedCount) return;
      const initialSchedule = usePostingIntervals ? { nextPostAt: nextAfterPost(new Date(), cfg) } : { retryAfterAt: null };
      await Schedule.updateOne({ _id: cfg.chatId },
        { $setOnInsert: initialSchedule }, { upsert: true, session });
      for (const job of selected) {
        await Delivery.updateOne({ channel: cfg.chatId, job: job._id },
          { $setOnInsert: { status: 'queued', destination: cfg.id, configRevision: cfg.revision } }, { upsert: true, session });
      }
    };
    const stage = async session => {
      // Operations sharing a MongoDB transaction must remain sequential.
      // Read settings inside the source transaction, including automatic retries.
      for (const cfg of await destinations(session)) await stageTarget(cfg, session);
    };
    if (outerSession) return stage(outerSession);
    return mongoose.connection.transaction(stage);
  }

  async function recoverDeliveries({ send, prepare, accepts = () => true, isDefinitiveRejection }) {
    if (!await canProcessClassifiedJobAlerts()) return [];
    const outcomes = [];
    const errors = [];
    for (const cfg of await destinations()) {
      if (!accepts(cfg)) continue;
      try { outcomes.push(await recoverDestination(cfg, { send, prepare, accepts, isDefinitiveRejection })); }
      catch (error) { errors.push(error); }
    }
    if (errors.length) throw errors[0];
    return outcomes;
  }

  async function recoverDestination(cfg, { send, prepare, accepts, isDefinitiveRejection }) {
    const now = new Date();
    const token = randomUUID();
    const lease = await Schedule.findOneAndUpdate({ _id: cfg.chatId, ...channelScheduleAvailable(now, { usePostingIntervals }) },
    { $set: { claimToken: token, claimExpiresAt: new Date(now.getTime() + LEASE_MS) } }, { new: true }).lean();
    if (!lease) return 'idle';
    const owned = { _id: cfg.chatId, claimToken: token };
    const release = async (availableAt, changes = {}, session) => {
      const availability = usePostingIntervals
        ? { nextPostAt: nextBroadcastWindowAt(availableAt, cfg) } : { retryAfterAt: availableAt };
      const result = await Schedule.updateOne(owned,
        { $set: { ...availability, claimToken: null, claimExpiresAt: null, ...changes } }, { session });
      if (!result.matchedCount) throw new Error('Channel posting lease was lost.');
    };
    // An interrupted send may already be visible in the channel. Hold the receipt
    // for review instead of sending the same alert again.
    // Settings may have changed between discovery and acquiring this chat's lease.
    cfg = (await destinations()).find(current => current.id === cfg.id && current.chatId === cfg.chatId && accepts(current));
    if (!cfg) { await release(nextQueueCheck()); return 'idle'; }
    const interrupted = await Delivery.updateMany({ channel: cfg.chatId, status: 'sending' },
      { $set: { status: 'uncertain', reason: 'interrupted_send' } });
    if (interrupted.modifiedCount) { await release(nextAfterPost(new Date(), cfg)); return 'uncertain'; }
    if (!isBroadcastWindowOpen(new Date(), cfg)) { await release(usePostingIntervals ? new Date() : null); return 'idle'; }
    for (let checked = 0; checked < 20; checked++) {
      const delivery = await Delivery.findOne({ channel: cfg.chatId, status: 'queued',
        $or: [{ retryAt: null }, { retryAt: { $lte: new Date() } }] }).sort({ createdAt: 1, _id: 1 }).lean();
      if (!delivery) break;
      // Historical queues were derived from member settings. They cannot be
      // adopted silently by a newly enabled public broadcast configuration.
      if (!Number.isInteger(delivery.configRevision) || delivery.configRevision < 1) {
        await Delivery.updateOne({ _id: delivery._id, status: 'queued' },
          { $set: { status: 'skipped', reason: 'legacy_configuration' } });
        continue;
      }
      const job = await Job.findById(delivery.job).lean();
      if (job?.status === 'active' && job.sourceAvailability?.state !== 'closed'
        && jobMatchesBroadcastFilters(job, cfg) && !isApplicationPromotionEligible(job)) {
        await Delivery.updateOne({ _id: delivery._id, status: 'queued' },
          { $set: { retryAt: applicationRetryAt(job), reason: 'applications_unavailable' } });
        continue;
      }
      if (!matches(job, cfg)) {
        await Delivery.updateOne({ _id: delivery._id, status: 'queued' },
          { $set: { status: 'skipped', reason: 'job_unavailable_or_filters_changed' } });
        continue;
      }
      const body = renderTemplate(cfg.template, job);
      if (prepare) {
        try { await prepare(cfg); }
        catch (error) {
          await release(nextQueueCheck());
          throw error;
        }
      }
      const started = await mongoose.connection.transaction(async session => {
        const liveLease = await Schedule.exists({ ...owned, claimExpiresAt: { $gt: new Date() } }).session(session);
        if (!liveLease) return false;
        // Administrative saves also write the settings and schedule. This write
        // prevents a stale configuration from starting a send after such a save.
        const active = await Settings.updateOne(currentSettings(cfg),
          { $inc: { dispatchRevision: 1 } }, { session });
        if (!active.matchedCount) return false;
        if (!isBroadcastWindowOpen(new Date(), cfg)) return false;
        const result = await Delivery.updateOne({ _id: delivery._id, status: 'queued' },
          { $set: { status: 'sending', lastAttemptAt: new Date(), reason: null,
            destination: cfg.id, configRevision: cfg.revision } }, { session });
        return result.modifiedCount > 0;
      });
      if (!started) { await release(nextQueueCheck()); return 'idle'; }
      // A transaction can finish after the window closes. No provider call has
      // happened yet, so it is safe to return this receipt to the queue.
      if (!isBroadcastWindowOpen(new Date(), cfg)) {
        await mongoose.connection.transaction(async session => {
          await Delivery.updateOne({ _id: delivery._id, status: 'sending' },
            { $set: { status: 'queued', retryAt: null } }, { session });
          await release(usePostingIntervals ? new Date() : null, {}, session);
        });
        return 'idle';
      }
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30_000);
      timeout.unref?.();
      let result;
      try {
        result = await send({ chatId: cfg.chatId, body, jobId: String(delivery.job), signal: controller.signal });
      } catch (error) {
        // A malformed HTTP 200 or a 5xx response can follow an accepted send.
        // Retry only known rejection responses; do not risk publishing twice.
        const rejected = isDefinitiveRejection(error);
        const now = new Date();
        const next = nextAfterPost(now, cfg);
        const retryAfterMs = (error?.retryAfterSeconds || 0) * 1000;
        const providerBackoff = retryAfterMs > 0 ? new Date(now.getTime() + retryAfterMs) : null;
        const retryAt = nextBroadcastWindowAt(new Date(Math.max((next ?? now).getTime(), (providerBackoff ?? now).getTime())), cfg);
        await mongoose.connection.transaction(async session => {
          await Delivery.updateOne({ _id: delivery._id, status: 'sending' }, { $set: {
            status: rejected ? 'queued' : 'uncertain', retryAt,
            reason: rejected ? 'provider_rejected' : 'send_outcome_unknown',
          } }, { session });
          await release(usePostingIntervals ? retryAt : providerBackoff, {}, session);
        });
        return rejected ? 'retry_queued' : 'uncertain';
      } finally { clearTimeout(timeout); }
      const sentAt = new Date();
      await mongoose.connection.transaction(async session => {
        await Delivery.updateOne({ _id: delivery._id, status: 'sending' }, { $set: {
          status: 'sent', sentAt, retryAt: null, providerMessageId: result.providerMessageId,
        } }, { session });
        await release(nextAfterPost(sentAt, cfg), { lastSentAt: sentAt }, session);
      });
      return 'sent';
    }
    await release(nextQueueCheck());
    return 'idle';
  }

  return { stageDeliveries, recoverDeliveries };
}
