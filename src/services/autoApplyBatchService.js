import AutoApplyBatch from '../models/AutoApplyBatch.js';
import AutoApplyProfile from '../models/AutoApplyProfile.js';
import AutoApplyAttempt from '../models/AutoApplyAttempt.js';
import Application from '../models/Application.js';
import { APIError } from '../middleware/errorHandler.js';
import { recordApplicationOpen, safeApplicationUrl } from './applicationService.js';
import { autoApplyTargetKey, hashValue, supportedTarget } from './autoApplyPolicy.js';
import { autoApplyEnabled, loadAutoApplySource, buildAutoApplyAttempt, publicAutoApplyAttempt, autoApplySourceKey, hasAutoApplyTargetConflict } from './autoApplyService.js';
import { requireAutoApplyOwner, withAutoApplyTransaction } from './autoApplyOwner.js';

export const MAX_AUTO_APPLY_BATCH_JOBS = 10;
const validJobId = value => typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
const validateIds = ids => {
  if (!Array.isArray(ids) || !ids.length || ids.length > MAX_AUTO_APPLY_BATCH_JOBS || ids.some(id => !validJobId(id))
    || new Set(ids.map(id => id.toLowerCase())).size !== ids.length) throw new APIError(400, 'Select between 1 and 10 different saved jobs.');
};
const attemptConflict = row => row && !['blocked', 'cancelled'].includes(row.status)
  ? row.status === 'unconfirmed' ? 'Check the previous submission outcome before applying again.' : 'An application for this job is already in progress or completed.' : '';
const actionable = ['queued_inspection', 'inspecting', 'review', 'queued_submission', 'submitting', 'unconfirmed'];

export async function previewAutoApplyBatch(user, input, { enabled = autoApplyEnabled(), loadSource = loadAutoApplySource, settings } = {}) {
  if (!enabled) throw new APIError(503, 'Automated applications are not enabled on this server.');
  validateIds(input?.jobIds);
  await requireAutoApplyOwner(user._id, user.sessionVersion);
  const profile = await AutoApplyProfile.findOne({ _id: user._id, user: user._id }).lean();
  const items = [];
  const targets = new Set();
  for (const value of input.jobIds) {
    const jobId = value.toLowerCase();
    try {
      const source = await loadSource(user, jobId, settings);
      const target = supportedTarget(safeApplicationUrl(source.job));
      if (!target) throw new APIError(422, 'Use the employer page. This job does not have a supported public Lever or Greenhouse form.');
      const targetKey = autoApplyTargetKey(target.url);
      if (targets.has(targetKey) || await hasAutoApplyTargetConflict(user._id, jobId, target.url)) throw new APIError(409, 'This employer vacancy is already selected, in progress or submitted under another job record.');
      const existing = await AutoApplyAttempt.findOne({ user: user._id, job: jobId }).lean();
      const conflict = attemptConflict(existing);
      if (conflict || await Application.exists({ user: user._id, job: jobId, status: 'applied' })) throw new APIError(409, conflict || 'This job is already recorded as applied.');
      targets.add(targetKey);
      items.push({ jobId, eligible: true, title: source.job.title, company: source.job.company,
        ...target, generationId: source.generationId, sourceKey: autoApplySourceKey(source) });
    } catch (error) {
      items.push({ jobId, eligible: false, reason: error.statusCode ? error.message : 'This job or its current tailored PDF is unavailable. Prepare the tailored resume and try again.' });
    }
  }
  return { profileRevision: profile?.revision || 0, profileConfirmed: Boolean(profile?.confirmedAt), items };
}

async function batchViews(rows) {
  if (!rows.length) return [];
  const attempts = await AutoApplyAttempt.find({ user: rows[0].user, _id: { $in: rows.flatMap(row => row.items.map(item => item.attemptId).filter(Boolean)) } }).lean();
  const byId = new Map(attempts.map(attempt => [attempt._id, attempt]));
  return rows.map(row => ({ id: row._id, authorizedAt: row.authorizedAt, createdAt: row.createdAt, items: row.items.map(item => {
    const attempt = byId.get(item.attemptId);
    const metadata = { jobId: item.jobId, title: item.title, company: item.company, url: item.url, generationId: item.generationId };
    if (item.skipReason) return { ...metadata, status: 'skipped', error: item.skipReason };
    return attempt?.reviewToken === item.reviewToken ? { ...metadata, ...publicAutoApplyAttempt(attempt) }
      : { ...metadata, status: 'superseded', error: 'This request was replaced by a newer application preparation.' };
  }) }));
}
const batchView = async row => (await batchViews([row]))[0];

export async function getAutoApplyBatch(user, id) {
  if (typeof id !== 'string' || !/^[a-f\d-]{36}$/i.test(id)) throw new APIError(404, 'Application selection not found.');
  const row = await AutoApplyBatch.findOne({ _id: id, user }).lean();
  if (!row) throw new APIError(404, 'Application selection not found.');
  return batchView(row);
}

export async function listAutoApplyBatches(user, { enabled = autoApplyEnabled(), cursor, updatedSince } = {}) {
  const checkedAt = new Date();
  let before = {};
  if (cursor !== undefined) {
    const match = typeof cursor === 'string' && /^(\d{1,15}):([a-f\d-]{36})$/i.exec(cursor);
    const date = match ? new Date(Number(match[1])) : null;
    if (!date || !Number.isFinite(date.getTime())) throw new APIError(400, 'Invalid application history position.');
    before = { $or: [{ createdAt: { $lt: date } }, { createdAt: date, _id: { $lt: match[2] } }] };
  }
  const since = updatedSince === undefined ? null : typeof updatedSince === 'string' ? new Date(updatedSince) : new Date(NaN);
  if (since && !Number.isFinite(since.getTime())) throw new APIError(400, 'Invalid application progress timestamp.');
  const page = await AutoApplyBatch.find({ user, ...before }).sort({ createdAt: -1, _id: -1 }).limit(6).lean();
  const hasMore = page.length > 5;
  const history = page.slice(0, 5);
  const watchedAttempts = await AutoApplyAttempt.distinct('_id', { user, $or: [
    { status: { $in: actionable } }, ...(since ? [{ updatedAt: { $gte: since } }] : []),
  ] });
  const watched = watchedAttempts.length ? await AutoApplyBatch.find({ user, 'items.attemptId': { $in: watchedAttempts } }).lean() : [];
  const rows = [...new Map([...history, ...watched].map(row => [row._id, row])).values()]
    .sort((a, b) => b.createdAt - a.createdAt || b._id.localeCompare(a._id));
  const last = history.at(-1);
  return { enabled, batches: await batchViews(rows), checkedAt: checkedAt.toISOString(),
    nextCursor: hasMore ? `${last.createdAt.getTime()}:${last._id}` : null };
}

export async function createAutoApplyBatch(user, input, { enabled = autoApplyEnabled(), loadSource = loadAutoApplySource, settings } = {}) {
  if (!enabled) throw new APIError(503, 'Automated applications are not enabled on this server.');
  if (!input || input.confirmed !== true) throw new APIError(400, 'Explicitly authorize submitting these selected applications.');
  validateIds(Array.isArray(input.jobs) ? input.jobs.map(item => item?.jobId) : null);
  if (Object.keys(input).some(key => !['requestKey', 'profileRevision', 'confirmed', 'jobs'].includes(key))
    || typeof input.requestKey !== 'string' || !/^[a-zA-Z0-9:_-]{1,100}$/.test(input.requestKey)
    || !Number.isSafeInteger(input.profileRevision) || input.profileRevision < 1
    || input.jobs.some(item => Object.keys(item).some(key => !['jobId', 'sourceKey'].includes(key)) || !/^[a-f\d]{64}$/.test(item.sourceKey || ''))) throw new APIError(400, 'Provide the current reviewed selection and application profile.');
  await requireAutoApplyOwner(user._id, user.sessionVersion);
  const jobs = input.jobs.map(item => ({ jobId: item.jobId.toLowerCase(), sourceKey: item.sourceKey }));
  const requestHash = hashValue({ jobs, profileRevision: input.profileRevision });
  const prior = await AutoApplyBatch.findOne({ user: user._id, requestKey: input.requestKey }).lean();
  const replay = row => {
    if (row.requestHash !== requestHash) throw new APIError(409, 'This request key belongs to a different selection. Review the selection again.');
    return batchView(row);
  };
  if (prior) return replay(prior);
  const sources = [];
  for (const item of jobs) {
    const source = await loadSource(user, item.jobId, settings);
    if (autoApplySourceKey(source) !== item.sourceKey) throw new APIError(409, 'A job or tailored resume changed. Review the selection again.');
    if (!supportedTarget(safeApplicationUrl(source.job))) throw new APIError(422, 'Select supported public Lever or Greenhouse forms.');
    sources.push({ ...item, source });
  }
  // _id itself enforces idempotence, including before secondary indexes exist.
  const digest = hashValue(`${user._id}:${input.requestKey}`);
  const id = `${digest.slice(0, 8)}-${digest.slice(8, 12)}-${digest.slice(12, 16)}-${digest.slice(16, 20)}-${digest.slice(20, 32)}`;
  try {
    await withAutoApplyTransaction(user, async session => {
      const completed = await AutoApplyBatch.findOne({ user: user._id, requestKey: input.requestKey }).session(session).lean();
      if (completed) {
        if (completed.requestHash !== requestHash) throw new APIError(409, 'This request key belongs to a different selection. Review the selection again.');
        return;
      }
      const profile = await AutoApplyProfile.findOneAndUpdate({ _id: user._id, user: user._id, revision: input.profileRevision, confirmedAt: { $ne: null } },
        { $inc: { authorizationFence: 1 } }, { session, new: true }).lean();
      if (!profile) throw new APIError(409, 'Your application details changed or need confirmation. Save them and review the selection again.');
      const authorizedAt = new Date();
      const items = [];
      for (const { jobId, source } of sources) {
        const existing = await AutoApplyAttempt.findOne({ user: user._id, job: jobId }).session(session).lean();
        const conflict = attemptConflict(existing);
        const metadata = { jobId, title: source.job.title, company: source.job.company, url: safeApplicationUrl(source.job), generationId: source.generationId };
        const duplicateTarget = await hasAutoApplyTargetConflict(user._id, jobId, metadata.url, { session });
        if (conflict || duplicateTarget || await Application.exists({ user: user._id, job: jobId, status: 'applied' }).session(session)) {
          items.push({ ...metadata, skipReason: conflict || (duplicateTarget ? 'This employer vacancy already has another application request.' : 'This job is already recorded as applied.') });
          continue;
        }
        const application = await recordApplicationOpen(user._id, source.job, new Date(), { session });
        const data = { ...buildAutoApplyAttempt(source, user, application._id), batchId: id, authorizationMode: 'selected_jobs', approvedAt: authorizedAt };
        const attemptId = `${user._id}:${jobId}`;
        await AutoApplyAttempt.findOneAndUpdate({ _id: attemptId, user: user._id },
          { $set: data, $setOnInsert: { user: user._id, job: jobId } }, { session, upsert: true, runValidators: true });
        items.push({ ...metadata, attemptId, reviewToken: data.reviewToken });
      }
      await AutoApplyBatch.create([{ _id: id, user: user._id, requestKey: input.requestKey, requestHash,
        profileRevision: profile.revision, profileSnapshot: { details: profile.details, savedAnswers: profile.savedAnswers },
        authorizedAt, sessionVersion: user.sessionVersion ?? 0, items }], { session });
    });
  } catch (error) {
    if (error.code === 11000) {
      const duplicate = await AutoApplyBatch.findOne({ user: user._id, requestKey: input.requestKey }).lean();
      if (duplicate) return replay(duplicate);
    }
    throw error;
  }
  return getAutoApplyBatch(user._id, id);
}
