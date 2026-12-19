import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import AutoApplyAttempt from '../models/AutoApplyAttempt.js';
import Application from '../models/Application.js';
import ApplicationEvent from '../models/ApplicationEvent.js';
import User from '../models/User.js';
import SiteSettings from '../models/SiteSettings.js';
import AutoApplyBatch from '../models/AutoApplyBatch.js';
import AutoApplyProfile from '../models/AutoApplyProfile.js';
import AutoApplyWorkerLease from '../models/AutoApplyWorkerLease.js';
import { APIError } from '../middleware/errorHandler.js';
import { getTailoredResumeArtifact } from './resumeTailoringService.js';
import { artifactBytes } from './resumeArtifactService.js';
import { recordApplicationOpen, recordApplicationEvidence, safeApplicationUrl } from './applicationService.js';
import { autoApplyTargetKey, hashValue, supportedTarget } from './autoApplyPolicy.js';
import { validEmail } from '../utils/validEmail.js';
import { resolveAutoApplyAnswers, savedAutoApplyAnswers } from './autoApplyAnswers.js';
import { rememberAutoApplyAnswers } from './autoApplyProfileService.js';
import { requireAutoApplyOwner, withAutoApplyTransaction } from './autoApplyOwner.js';

export const autoApplyEnabled = () => process.env.AUTO_APPLY_ENABLED === 'true';
const ownerFilter = (user, version) => ({ _id: user, deactivated: { $ne: true }, accountDeletingAt: null, ...(version === undefined ? {} : { sessionVersion: version }) });
async function requireOwner(user, version) {
  await requireAutoApplyOwner(user, version);
}

export async function cleanupInactiveAutoApplyData(user) {
  if (await User.exists({ _id: user, accountDeletingAt: null })) return false;
  await Promise.all([AutoApplyAttempt.deleteMany({ user }), AutoApplyBatch.deleteMany({ user }), AutoApplyProfile.deleteMany({ user }), Application.deleteMany({ user }), ApplicationEvent.deleteMany({ user })]);
  return true;
}
export const publicAutoApplyAttempt = row => row ? ({ id: row._id, jobId: String(row.job), status: row.status, provider: row.provider, url: row.url, title: row.title, company: row.company,
  generationId: row.generationId, reviewToken: row.reviewToken, fields: row.manifest?.fields || [], answers: row.answers || {},
  approvedAt: row.approvedAt, submitStartedAt: row.submitStartedAt, error: row.error || '', confirmation: row.confirmation || '' }) : null;
const publicAttempt = publicAutoApplyAttempt;

export const autoApplyEmployerScope = url => {
  const parsed = new URL(url);
  return `${parsed.hostname}/${parsed.pathname.split('/').filter(Boolean)[0]}`;
};

export const autoApplySourceKey = source => hashValue({ target: supportedTarget(safeApplicationUrl(source.job)),
  generationId: source.generationId, pdfSha: hashValue(source.pdf), jobHash: source.jobHash });

export async function hasAutoApplyTargetConflict(user, job, url, { session = null, submittedOnly = false } = {}) {
  const targetKey = autoApplyTargetKey(url);
  const filter = { user, job: { $ne: job }, $or: submittedOnly
    ? [{ status: 'applied' }, { submitStartedAt: { $ne: null } }]
    : [{ status: { $nin: ['blocked', 'cancelled'] } }, { submitStartedAt: { $ne: null } }] };
  if (await AutoApplyAttempt.exists({ ...filter, targetKey }).session(session)) return true;
  // Attempts made before vacancy identities were stored remain protected.
  const legacy = await AutoApplyAttempt.find({ ...filter, targetKey: { $in: [null, ''] } }).select('url').session(session).lean();
  return legacy.some(row => autoApplyTargetKey(row.url) === targetKey);
}

export function buildAutoApplyAttempt(source, user, application) {
  const target = supportedTarget(safeApplicationUrl(source.job));
  if (!target) throw new APIError(422, 'Use the employer website for this application.');
  return { status: 'queued_inspection', sessionVersion: user.sessionVersion ?? 0, application,
    ...target, targetKey: autoApplyTargetKey(target.url), title: source.job.title, company: source.job.company, generationId: source.generationId, pdfSha: hashValue(source.pdf), jobHash: source.jobHash,
    reviewToken: randomUUID(), manifest: null, formHash: '', answers: {}, approvedAt: null, submitStartedAt: null,
    authorizationMode: 'reviewed', batchId: null, error: '', confirmation: '', leaseToken: '', leaseUntil: new Date(0) };
}

export async function loadAutoApplySource(user, jobId, settings) {
  const { artifact, job } = await getTailoredResumeArtifact(user, jobId, settings);
  const owner = await User.findOne(ownerFilter(user._id)).select('email profile.name').lean();
  if (!owner) throw new APIError(401, 'Your account is no longer active.');
  return { job, pdf: artifactBytes(artifact.pdf), generationId: artifact._id, jobHash: artifact.sourceJobHash,
    profile: { name: owner.profile?.name || '', email: owner.email || '' } };
}

function requireUnchanged(row, source) {
  const target = supportedTarget(safeApplicationUrl(source.job));
  if (!target || target.url !== row.url || source.generationId !== row.generationId || hashValue(source.pdf) !== row.pdfSha || source.jobHash !== row.jobHash) {
    throw new APIError(409, 'The job or resume changed. Prepare and review a new application.');
  }
}

export async function getAutoApplyAttempt(user, jobId, { enabled = autoApplyEnabled() } = {}) {
  if (!mongoose.isObjectIdOrHexString(jobId)) throw new APIError(400, 'Invalid job ID.');
  const row = await AutoApplyAttempt.findOne({ user, job: jobId }).lean();
  return { enabled, attempt: publicAttempt(row) };
}

export async function createAutoApplyAttempt(user, jobId, { enabled = autoApplyEnabled(), loadSource = loadAutoApplySource, settings } = {}) {
  if (!enabled) throw new APIError(503, 'Automated applications are not enabled on this server.');
  if (!mongoose.isObjectIdOrHexString(jobId)) throw new APIError(400, 'Invalid job ID.');
  await requireOwner(user._id, user.sessionVersion ?? 0);
  const id = `${user._id}:${jobId}`;
  const existing = await AutoApplyAttempt.findOne({ _id: id, user: user._id }).lean();
  if (existing?.status === 'unconfirmed') throw new APIError(409, 'Check the employer site or your email and confirm the outcome before another submission.');
  if (existing && !['blocked', 'cancelled'].includes(existing.status)) return publicAttempt(existing);
  if (await Application.exists({ user: user._id, job: jobId, status: 'applied' })) throw new APIError(409, 'This job is already recorded as applied.');
  const source = await loadSource(user, jobId, settings);
  const target = supportedTarget(safeApplicationUrl(source.job));
  if (!target) throw new APIError(422, 'Automated submission supports public Lever and Greenhouse job forms. Use Apply for this employer.');
  if (await hasAutoApplyTargetConflict(user._id, jobId, target.url)) throw new APIError(409, 'This employer vacancy already has another application request.');
  const application = await recordApplicationOpen(user._id, source.job);
  const data = buildAutoApplyAttempt(source, user, application._id);
  try {
    const row = await AutoApplyAttempt.findOneAndUpdate({ _id: id, user: user._id, status: { $in: ['blocked', 'cancelled'] } },
      { $set: data, $setOnInsert: { user: user._id, job: jobId } }, { upsert: true, new: true, runValidators: true });
    await requireOwner(user._id, user.sessionVersion ?? 0);
    return publicAttempt(row);
  } catch (error) {
    if (await cleanupInactiveAutoApplyData(user._id)) {
      throw new APIError(401, 'Your account is no longer active.');
    }
    if (error.code === 11000) return publicAttempt(await AutoApplyAttempt.findOne({ _id: id, user: user._id }).lean());
    throw error;
  }
}

export function validateAutoApplyAnswers(manifest, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || JSON.stringify(input).length > 50000) throw new APIError(400, 'Provide the reviewed application answers.');
  const fields = manifest?.fields || [];
  if (Object.keys(input).some(key => !fields.some(field => field.key === key && field.kind !== 'file'))) throw new APIError(400, 'The application contains an unknown answer.');
  const answers = {};
  for (const field of fields) {
    if (field.kind === 'file') continue;
    const value = input[field.key];
    if (field.kind === 'checkbox') {
      if ((value !== undefined && typeof value !== 'boolean') || (field.required && value !== true)) throw new APIError(400, `Review ${field.label}.`);
      answers[field.key] = value === true; continue;
    }
    if (value !== undefined && typeof value !== 'string') throw new APIError(400, `Provide text for ${field.label}.`);
    const text = (value || '').trim();
    if ((field.required && !text) || text.length > Math.min(field.maxLength > 0 ? field.maxLength : 5000, 5000)) throw new APIError(400, `Complete ${field.label}.`);
    if (text && ['select', 'radio'].includes(field.kind) && !field.options?.some(option => option.value === text)) throw new APIError(400, `Choose a listed answer for ${field.label}.`);
    if (text && field.kind === 'email' && !validEmail(text)) throw new APIError(400, `Enter a valid email for ${field.label}.`);
    if (text && field.kind === 'url') { try { if (!['https:', 'http:'].includes(new URL(text).protocol)) throw new Error(); } catch { throw new APIError(400, `Enter a valid link for ${field.label}.`); } }
    answers[field.key] = text;
  }
  return answers;
}

export async function approveAutoApplyAttempt(user, id, input, { enabled = autoApplyEnabled(), loadSource = loadAutoApplySource, settings } = {}) {
  if (!enabled) throw new APIError(503, 'Automated applications are not enabled on this server.');
  await requireOwner(user._id, user.sessionVersion ?? 0);
  const row = await AutoApplyAttempt.findOne({ _id: id, user: user._id, status: 'review', reviewToken: typeof input.reviewToken === 'string' ? input.reviewToken : '' }).lean();
  if (!row || input.confirm !== true) throw new APIError(409, 'Review this application and explicitly approve submission.');
  const source = await loadSource(user, String(row.job), settings);
  requireUnchanged(row, source);
  const answers = validateAutoApplyAnswers(row.manifest, input.answers);
  if (input.rememberAnswers !== undefined && typeof input.rememberAnswers !== 'boolean') throw new APIError(400, 'Choose whether to remember these answers.');
  return withAutoApplyTransaction(user, async session => {
    const updated = await AutoApplyAttempt.findOneAndUpdate({ _id: id, user: user._id, status: 'review', reviewToken: row.reviewToken }, {
      $set: { answers, status: 'queued_submission', authorizationMode: 'reviewed', approvedAt: new Date(), sessionVersion: user.sessionVersion ?? 0 },
    }, { session, new: true });
    if (!updated) throw new APIError(409, 'This application changed. Reload before submitting.');
    if (input.rememberAnswers === true) await rememberAutoApplyAnswers(user,
      savedAutoApplyAnswers(row.manifest, answers, row.provider, autoApplyEmployerScope(row.url)), session);
    return publicAttempt(updated);
  });
}

export async function cancelAutoApplyAttempt(user, id) {
  const row = await AutoApplyAttempt.findOneAndUpdate({ _id: id, user, status: { $in: ['queued_inspection', 'inspecting', 'review', 'queued_submission', 'submitting'] }, submitStartedAt: null },
    { $set: { status: 'cancelled', leaseToken: '', leaseUntil: new Date(0) } }, { new: true });
  if (!row) throw new APIError(409, 'Submission has started or this request is no longer pending.');
  return publicAttempt(row);
}

function prefill(fields, profile) {
  return Object.fromEntries(fields.filter(field => field.kind !== 'file').map(field => {
    let value = field.kind === 'checkbox' ? false : '';
    if (field.kind === 'email' || /^e-?mail(?: address)?$/i.test(field.label.trim())) value = profile.email || '';
    if (/^(?:full |your )?name$/i.test(field.label.trim())) value = profile.name || '';
    return [field.key, value];
  }));
}

async function selectedAuthorization(row) {
  const batch = await AutoApplyBatch.findOne({ _id: row.batchId, user: row.user, sessionVersion: row.sessionVersion,
    authorizedAt: row.approvedAt, items: { $elemMatch: { attemptId: row._id, reviewToken: row.reviewToken } } }).lean();
  if (!batch) throw new APIError(409, 'This selection authorization changed. Prepare and authorize the application again.');
  return batch;
}

export async function processAutoApplyQueue(options = {}) {
  if (!(options.enabled ?? autoApplyEnabled())) return { processed: 0 };
  const now = options.now || new Date();
  const token = randomUUID();
  try {
    await AutoApplyWorkerLease.findOneAndUpdate({ _id: 'playwright', until: { $lte: now } },
      { $set: { token, until: new Date(now.getTime() + 5 * 60000) } }, { upsert: true });
  } catch (error) {
    if (error.code === 11000) return { processed: 0 };
    throw error;
  }
  try { return await processAutoApplyJob({ ...options, workerToken: token, now }); }
  finally { await AutoApplyWorkerLease.deleteOne({ _id: 'playwright', token }); }
}

async function processAutoApplyJob({ enabled = autoApplyEnabled(), loadSource = loadAutoApplySource, browser, now = new Date(), workerToken } = {}) {
  if (!enabled) return { processed: 0 };
  await AutoApplyAttempt.updateMany({ status: 'submitting', leaseUntil: { $lte: now }, submitStartedAt: { $ne: null } }, {
    $set: { status: 'unconfirmed', error: 'Submission may have reached the employer. Check the employer site or email; this request will not be retried.', leaseToken: '' },
  });
  await AutoApplyAttempt.updateMany({ status: 'submitting', leaseUntil: { $lte: now }, submitStartedAt: null }, {
    $set: { status: 'blocked', error: 'The worker stopped before submitting. Prepare and review the application again.', leaseToken: '' },
  });
  const leaseToken = randomUUID();
  const row = await AutoApplyAttempt.findOneAndUpdate({ $or: [{ status: { $in: ['queued_inspection', 'queued_submission'] } }, { status: 'inspecting', leaseUntil: { $lte: now } }] },
    [{ $set: { status: { $cond: [{ $eq: ['$status', 'queued_submission'] }, 'submitting', 'inspecting'] }, leaseToken, leaseUntil: new Date(now.getTime() + 5 * 60000), updatedAt: now } }],
    { new: true, updatePipeline: true, sort: { createdAt: 1 } }).select('+leaseToken').lean();
  if (!row) return { processed: 0 };
  const lease = { _id: row._id, user: row.user, status: row.status, reviewToken: row.reviewToken, leaseToken };
  let submitStarted = false;
  try {
    await requireOwner(row.user, row.sessionVersion);
    const settings = await SiteSettings.findOne().lean();
    const source = await loadSource({ _id: row.user }, String(row.job), settings);
    requireUnchanged(row, source);
    const adapter = browser || await import('./autoApplyBrowser.js');
    if (row.status === 'inspecting') {
      const result = await adapter.inspect({ url: row.url, provider: row.provider });
      if (!result.manifest || result.reason) throw new APIError(422, result.reason || 'This form cannot be completed automatically. Use the employer website.');
      let answers = prefill(result.manifest.fields, source.profile);
      let status = 'review'; let error = '';
      if (row.authorizationMode === 'selected_jobs') {
        const batch = await selectedAuthorization(row);
        const resolved = resolveAutoApplyAnswers(result.manifest, batch.profileSnapshot, row.provider, autoApplyEmployerScope(row.url));
        answers = resolved.answers;
        if (resolved.ready) {
          try { answers = validateAutoApplyAnswers(result.manifest, answers); status = 'queued_submission'; }
          catch (validation) { error = validation.statusCode ? validation.message : 'Review the application answers.'; }
        } else error = 'Answer the remaining required questions to continue this application.';
      }
      await AutoApplyAttempt.updateOne(lease, { $set: { status, manifest: result.manifest, formHash: hashValue(result.manifest),
        answers, ...(status === 'review' ? { approvedAt: null } : {}), error, leaseToken: '', leaseUntil: new Date(0) } });
    } else {
      if (!row.approvedAt) throw new APIError(409, 'Submission needs approval.');
      if (row.authorizationMode === 'selected_jobs') await selectedAuthorization(row);
      validateAutoApplyAnswers(row.manifest, row.answers);
      const result = await adapter.submit({ url: row.url, provider: row.provider, manifest: row.manifest, formHash: row.formHash, answers: row.answers, pdf: source.pdf,
        beforeSubmit: async () => {
          await requireOwner(row.user, row.sessionVersion);
          if (!await AutoApplyWorkerLease.exists({ _id: 'playwright', token: workerToken, until: { $gt: new Date() } })) throw new APIError(409, 'The application worker lease expired before submitting.');
          requireUnchanged(row, await loadSource({ _id: row.user }, String(row.job), settings));
          if (await Application.exists({ _id: row.application, user: row.user, status: 'applied' })) throw new APIError(409, 'This application is already recorded as applied.');
          if (await hasAutoApplyTargetConflict(row.user, row.job, row.url, { submittedOnly: true })) throw new APIError(409, 'This employer vacancy already has a submitted or unconfirmed application.');
          const changed = await AutoApplyAttempt.updateOne({ ...lease, submitStartedAt: null, leaseUntil: { $gt: new Date() } }, { $set: { submitStartedAt: new Date() } });
          if (!changed.matchedCount) throw new APIError(409, 'Submission was cancelled or the approval changed.');
          submitStarted = true;
        },
      });
      if (!['applied', 'blocked', 'unconfirmed'].includes(result.status) || (result.status === 'applied' && (!submitStarted || !result.confirmation))) throw new Error('Invalid submission result.');
      // A page error after clicking is not proof of rejection: the employer may
      // have accepted the POST before its response or client script failed.
      if (submitStarted && result.status === 'blocked') result.status = 'unconfirmed';
      if (result.status === 'applied') {
        const application = await recordApplicationEvidence(row.user, row.application, { key: `auto:${row.reviewToken}`, source: 'auto_apply', observedAt: new Date(),
          summary: result.confirmation, reference: row._id });
        if (!application) throw new Error('Could not record the submitted application.');
      }
      await AutoApplyAttempt.updateOne(lease, { $set: { status: result.status, confirmation: String(result.confirmation || '').slice(0, 500),
        error: String(result.reason || '').slice(0, 500), leaseToken: '', leaseUntil: new Date(0) } });
    }
    return { processed: 1 };
  } catch (error) {
    // Once the durable submit boundary is crossed, no exception is retryable.
    await AutoApplyAttempt.updateOne(lease, { $set: { status: submitStarted ? 'unconfirmed' : 'blocked', leaseToken: '', leaseUntil: new Date(0),
      error: submitStarted ? 'Submission may have reached the employer. Check the employer site or email before applying again.'
        : error.statusCode ? error.message.slice(0, 500) : 'The employer form could not be prepared. Use the employer website or try preparing again.',
    } });
    return { processed: 1, failed: true };
  }
}
