import mongoose from 'mongoose';
import { randomInt } from 'node:crypto';
import AdminAudit from '../models/AdminAudit.js';
import { hasSavedFilters, jobMatchesSavedFilters } from './jobFilterMatcher.js';
import { normalizeProfilePreferenceFilters } from '../utils/profilePreferenceFilters.js';
import { ROLE_DOMAIN_OPTIONS, WORK_ARRANGEMENT_OPTIONS } from '../constants/jobFilterTaxonomy.js';
import { nextBroadcastWindowAt, validateBroadcastWindow, validatePostingWindows } from './telegramBroadcastWindow.js';
import { isJobAbovePublicExperienceLimit } from '../utils/publicJobExperienceScope.js';

const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
export function jobMatchesBroadcastFilters(job, cfg) {
  if (!job || isJobAbovePublicExperienceLimit(job)) return false;
  if (cfg.matchAll) return true;
  const filters = normalizeProfilePreferenceFilters(cfg.filters);
  if (!hasSavedFilters(filters)) return false;
  return jobMatchesSavedFilters({ job, filters, ignoreProfileEligibility: true });
}

function validateFilters(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('Provide job filters as an object.');
  const listKeys = ['company', 'jobType', 'location', 'roleDomain', 'workArrangement', 'datePostedDays'];
  if (Object.keys(input).some(key => ![...listKeys, 'experienceYear', 'sortBy'].includes(key))) fail('Unsupported job filter.');
  for (const key of listKeys) if (input[key] !== undefined && (!Array.isArray(input[key]) || input[key].length > 20
    || input[key].some(value => typeof value !== 'string' || !value.trim() || value.length > 80))) fail(`Choose up to 20 valid ${key} values.`);
  const filters = normalizeProfilePreferenceFilters(input);
  if (!['', 'unspecified', ...Array.from({ length: 16 }, (_, index) => String(index))].includes(filters.experienceYear)) fail('Choose a valid experience year.');
  if (filters.jobType.some(type => !['Intern', 'Full-time Fresher', 'Full-time Experienced', 'Contract'].includes(type))) fail('Choose a valid job type.');
  if (filters.roleDomain.some(domain => !ROLE_DOMAIN_OPTIONS.includes(domain))) fail('Choose a valid role domain.');
  if (filters.workArrangement.some(mode => !WORK_ARRANGEMENT_OPTIONS.includes(mode))) fail('Choose a valid work mode.');
  if (input.datePostedDays && filters.datePostedDays.length !== new Set(input.datePostedDays).size) fail('Choose a valid listing freshness filter.');
  return filters;
}

export function createBroadcastSettingsService({ platform, destinationIds, defaultChatId, defaultTemplate,
  defaultPostingWindows, validateChatId, validateTemplate, validatePublishingSchedule, Settings, Schedule, Delivery,
  retainClearedReceipts = false }) {
  const usePostingIntervals = !validatePublishingSchedule;
  const asConfig = doc => ({ id: doc._id, enabled: doc.enabled, chatId: doc.chatId,
    startTime: doc.startTime ?? '', endTime: doc.endTime ?? '', postingWindows: doc.postingWindows,
    minIntervalMinutes: doc.minIntervalMinutes, maxIntervalMinutes: doc.maxIntervalMinutes, matchAll: doc.matchAll,
    filters: normalizeProfilePreferenceFilters(doc.filters), template: doc.template, revision: doc.revision,
    ...(validatePublishingSchedule ? { publishingSchedule: validatePublishingSchedule(doc.publishingSchedule) } : {}),
  });
  const auditPrefix = `${platform.toLowerCase()}_broadcast`;
  const visible = retainClearedReceipts ? { archivedAt: null } : {};
  const ensureDestination = id => {
    if (!destinationIds.includes(id)) fail(destinationIds.length > 1 ? 'Choose channel or group.' : 'Choose channel.');
  };
  const forDestination = config => ({ $or: [
    { destination: config.id }, { channel: config.chatId, destination: { $exists: false } },
  ] });
  const defaults = id => asConfig({ _id: id, enabled: false, chatId: defaultChatId(id),
    minIntervalMinutes: 20, maxIntervalMinutes: 30, matchAll: false, filters: {}, template: defaultTemplate, revision: 0,
    postingWindows: defaultPostingWindows });

  async function getActiveBroadcastSettings({ session } = {}) {
    const query = Settings.find({ enabled: true, revision: { $gte: 1 } });
    if (session) query.session(session);
    return (await query.lean()).map(asConfig);
  }

  async function withStats(config) {
    const [groups, schedule] = await Promise.all([
      Delivery.aggregate([{ $match: { channel: config.chatId, ...visible } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      Schedule.findById(config.chatId).lean(),
    ]);
    const counts = Object.fromEntries(groups.map(group => [group._id, group.count]));
    const availableAt = usePostingIntervals ? schedule?.nextPostAt
      : counts.queued ? schedule?.retryAfterAt ?? new Date() : null;
    return { ...config, stats: { queued: counts.queued || 0, sending: counts.sending || 0, sent: counts.sent || 0,
      skipped: counts.skipped || 0, uncertain: counts.uncertain || 0,
      nextPostAt: config.enabled && availableAt
        ? nextBroadcastWindowAt(new Date(Math.max(Date.now(), new Date(availableAt).getTime())), config) : null,
      lastSentAt: schedule?.lastSentAt ?? null } };
  }

  async function listBroadcastSettings() {
    const docs = await Settings.find().lean();
    return Promise.all(destinationIds.map(id => {
      const doc = docs.find(item => item._id === id);
      return withStats(doc ? asConfig(doc) : defaults(id));
    }));
  }

  function validateBroadcastSettings(id, body) {
    ensureDestination(id);
    if (!body || typeof body !== 'object' || Array.isArray(body)) fail('Provide destination settings.');
    const keys = ['enabled', 'chatId', 'minIntervalMinutes', 'maxIntervalMinutes', 'startTime', 'endTime', 'postingWindows', 'matchAll', 'filters', 'template', 'revision'];
    if (validatePublishingSchedule) keys.push('publishingSchedule');
    if (Object.keys(body).some(key => !keys.includes(key))) fail('Unsupported destination setting.');
    if (typeof body.enabled !== 'boolean' || typeof body.matchAll !== 'boolean') fail('Enabled and matchAll must be true or false.');
    if (!Number.isInteger(body.revision) || body.revision < 0) fail('Provide the settings revision.');
    if (usePostingIntervals && (![body.minIntervalMinutes, body.maxIntervalMinutes].every(value => Number.isInteger(value) && value >= 1 && value <= 1440)
      || body.maxIntervalMinutes < body.minIntervalMinutes)) fail('Choose an interval range from 1 to 1440 minutes, with maximum at least minimum.');
    const chatId = validateChatId(id, body.chatId, body.enabled);
    const filters = validateFilters(body.filters);
    const window = validateBroadcastWindow(body);
    const postingWindows = validatePostingWindows(body);
    if (body.enabled && !body.matchAll && !hasSavedFilters(filters)) fail('Choose at least one job filter or explicitly select all jobs.');
    const publishingSchedule = body.publishingSchedule === undefined ? undefined : validatePublishingSchedule(body.publishingSchedule);
    return { enabled: body.enabled, chatId,
      ...(usePostingIntervals ? { minIntervalMinutes: body.minIntervalMinutes, maxIntervalMinutes: body.maxIntervalMinutes } : {}),
      ...window, postingWindows, matchAll: body.matchAll, filters, template: validateTemplate(body.template), revision: body.revision,
      ...(publishingSchedule ? { publishingSchedule } : {}),
    };
  }

  async function saveBroadcastSettings(id, body, adminId) {
    const validated = validateBroadcastSettings(id, body);
    try {
      await mongoose.connection.transaction(async session => {
        const current = await Settings.findById(id).session(session).lean();
        // A paused save can retain its bound destination when the runtime setting is absent.
        const next = { ...validated, chatId: validated.chatId ?? current?.chatId ?? '' };
        if ((current?.revision ?? 0) !== next.revision) fail('Settings changed in another session. Reload before saving.', 409);
        if (next.publishingSchedule && JSON.stringify(next.publishingSchedule) !== JSON.stringify(validatePublishingSchedule(current?.publishingSchedule))) {
          next.publishingScheduleSetAt = new Date();
        }
        const duplicate = next.chatId && await Settings.exists({ _id: { $ne: id }, chatId: next.chatId }).session(session);
        if (duplicate) fail(`Channel and group must use different ${platform} chat IDs.`);
        for (const chat of new Set([current?.chatId, next.chatId].filter(Boolean))) {
          const schedule = await Schedule.findById(chat).session(session).lean();
          if (schedule?.claimToken && schedule.claimExpiresAt > new Date()) fail(`A ${platform} post is in progress. Retry saving shortly.`, 409);
          if (!usePostingIntervals) continue;
          const changed = !current || !current.enabled || current.chatId !== next.chatId
            || (current.startTime ?? '') !== next.startTime || (current.endTime ?? '') !== next.endTime
            || JSON.stringify(current?.postingWindows) !== JSON.stringify(next.postingWindows)
            || current.minIntervalMinutes !== next.minIntervalMinutes || current.maxIntervalMinutes !== next.maxIntervalMinutes;
          const candidate = changed || !schedule?.nextPostAt
            ? new Date(Date.now() + randomInt(next.minIntervalMinutes * 60000, next.maxIntervalMinutes * 60000 + 1)) : schedule.nextPostAt;
          const nextPostAt = nextBroadcastWindowAt(new Date(Math.max(Date.now(), new Date(candidate).getTime())), next);
          await Schedule.updateOne({ _id: chat }, { $set: { nextPostAt } }, { upsert: true, session });
        }
        if (current?.chatId && current.chatId !== next.chatId) {
          await Delivery.updateMany({ channel: current.chatId, destination: id, status: 'queued' },
            { $set: { status: 'skipped', reason: 'destination_changed', retryAt: null } }, { session });
        }
        if (next.chatId) {
          await Delivery.updateMany({ channel: next.chatId, status: 'queued',
            $or: [{ configRevision: { $exists: false } }, { configRevision: null }, { configRevision: { $lt: 1 } }] },
          { $set: { status: 'skipped', reason: 'legacy_configuration', destination: id, retryAt: null } }, { session });
        }
        await Settings.findOneAndUpdate({ _id: id }, { $set: { ...next, revision: next.revision + 1, updatedBy: adminId } },
          { upsert: true, new: true, runValidators: true, session });
        await AdminAudit.create([{ admin: adminId, action: `${auditPrefix}_settings_updated`, targetType: Settings.modelName,
          details: JSON.stringify({ destination: id, chatId: next.chatId, enabled: next.enabled, revision: next.revision + 1 }) }], { session });
      });
    } catch (error) {
      if (error?.code === 11000) fail(error.keyPattern?._id ? 'Settings changed in another session. Reload before saving.' : `Channel and group must use different ${platform} chat IDs.`, error.keyPattern?._id ? 409 : 400);
      throw error;
    }
    return withStats(asConfig(await Settings.findById(id).lean()));
  }

  async function clearBroadcastQueue(id, adminId) {
    ensureDestination(id);
    const clearedCount = await mongoose.connection.transaction(async session => {
      const current = await Settings.findById(id).session(session).lean();
      const config = current ? asConfig(current) : defaults(id);
      const schedule = await Schedule.findById(config.chatId).session(session).lean();
      if (schedule?.claimToken && schedule.claimExpiresAt > new Date()) {
        fail(`A ${platform} post is in progress. Retry clearing shortly.`, 409);
      }
      // Serialize clearing with settings saves and publication staging.
      if (current) await Settings.updateOne({ _id: id }, { $inc: { dispatchRevision: 1 } }, { session });
      // Keep receipts so replaying a publication cannot queue cleared jobs again.
      const result = await Delivery.updateMany({ status: 'queued', ...visible, ...forDestination(config) },
      { $set: { status: 'skipped', reason: 'cleared_by_admin', retryAt: null } }, { session });
      await AdminAudit.create([{ admin: adminId, action: `${auditPrefix}_queue_cleared`, targetType: Settings.modelName,
        details: JSON.stringify({ destination: id, clearedCount: result.modifiedCount }) }], { session });
      return result.modifiedCount;
    });
    const current = await Settings.findById(id).lean();
    return { clearedCount, destination: await withStats(current ? asConfig(current) : defaults(id)) };
  }

  async function clearBroadcastHistory(id, adminId) {
    ensureDestination(id);
    const clearedCount = await mongoose.connection.transaction(async session => {
      const current = await Settings.findById(id).session(session).lean();
      const config = current ? asConfig(current) : defaults(id);
      const schedule = await Schedule.findById(config.chatId).session(session).lean();
      if (schedule?.claimToken && schedule.claimExpiresAt > new Date()) {
        fail(`A ${platform} post is in progress. Retry clearing shortly.`, 409);
      }
      // Serialize the reset with settings saves and publication staging.
      if (current) await Settings.updateOne({ _id: id }, { $inc: { dispatchRevision: 1 } }, { session });
      const filter = forDestination(config);
      let cleared;
      if (retainClearedReceipts) {
        const scope = { ...filter, ...visible };
        await Delivery.updateMany({ ...scope, status: 'queued' },
          { $set: { status: 'skipped', reason: 'cleared_by_admin', retryAt: null } }, { session });
        await Delivery.updateMany({ ...scope, status: 'sending' },
          { $set: { status: 'uncertain', reason: 'interrupted_send' } }, { session });
        cleared = (await Delivery.updateMany(scope, { $set: { archivedAt: new Date() } }, { session })).modifiedCount;
      } else {
        cleared = (await Delivery.deleteMany(filter, { session })).deletedCount;
      }
      // New publications create a fresh schedule after the reset.
      await Schedule.deleteOne({ _id: config.chatId }, { session });
      await AdminAudit.create([{ admin: adminId, action: `${auditPrefix}_history_cleared`, targetType: Settings.modelName,
        details: JSON.stringify({ destination: id, clearedCount: cleared }) }], { session });
      return cleared;
    });
    const current = await Settings.findById(id).lean();
    return { clearedCount, destination: await withStats(current ? asConfig(current) : defaults(id)) };
  }

  async function getBroadcastLogs(id) {
    ensureDestination(id);
    const doc = await Settings.findById(id).lean();
    const config = doc ? asConfig(doc) : defaults(id);
    const rows = await Delivery.find({ ...forDestination(config), ...visible }).sort({ createdAt: -1, _id: -1 }).limit(20)
      .select('destination channel job status reason createdAt sentAt providerMessageId configRevision')
      .populate({ path: 'job', select: 'title company' }).lean();
    return rows.map(row => ({ id: String(row._id), destination: row.destination || id, chatId: row.channel,
      job: row.job ? { title: row.job.title, company: row.job.company } : null,
      status: row.status, reason: row.reason, createdAt: row.createdAt, sentAt: row.sentAt,
      providerMessageId: row.providerMessageId, configRevision: row.configRevision }));
  }

  return { getActiveBroadcastSettings, listBroadcastSettings, validateBroadcastSettings, saveBroadcastSettings,
    clearBroadcastQueue, clearBroadcastHistory, getBroadcastLogs };
}
