import { safeSourceUrl } from './jobProvenance.js';

export const APPLICATION_STATUSES = ['available', 'temporarily_unavailable', 'unverified', 'unavailable'];
export const APPLICATION_UNVERIFIED_MESSAGE = 'Application availability could not be confirmed on the employer portal. Please check again later.';
export const APPLICATION_TEMPORARY_MESSAGE = 'Applications on the employer portal are temporarily unavailable. Please try again later.';
export const APPLICATION_CLOSED_MESSAGE = 'The employer is no longer accepting applications for this vacancy.';
export const APPLICATION_SUCCESS_TTL_MS = 24 * 60 * 60 * 1000;
export const APPLICATION_RETRY_DELAYS = [15 * 60_000, 2 * 60 * 60_000, 24 * 60 * 60_000];

export const availabilityDate = value => {
  if (value == null || value === '') return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
};

export function resolveApplicationAvailabilityUrl(job, value) {
  const url = safeSourceUrl(value);
  if (!url) return null;
  const parsed = new URL(url);
  // Repair historical VisAI rows whose old parser lost the employer-declared fragment.
  if (parsed.hostname === 'hrmax.myadrenalin.com' && parsed.pathname === '/CandidateMAX/'
    && !parsed.hash && !parsed.search
    && (job?.source === 'visailabs' || safeSourceUrl(job?.sourceUrl)?.startsWith('https://visailabs.com/careers/'))) {
    return url + '#/?CompanyID=ECON';
  }
  return url;
}

export function adrenalinPortal(value) {
  const url = safeSourceUrl(value);
  if (!url) return null;
  const parsed = new URL(url);
  if (parsed.hostname !== 'hrmax.myadrenalin.com' || parsed.port || parsed.pathname !== '/CandidateMAX/') return null;
  const fragment = parsed.hash.slice(1);
  const companyId = new URLSearchParams(fragment.includes('?') ? fragment.slice(fragment.indexOf('?') + 1) : '')
    .get('CompanyID') || parsed.searchParams.get('CompanyID');
  return { url, companyId: /^[a-z0-9_-]{1,64}$/i.test(companyId || '') ? companyId : null,
    baseUrl: parsed.origin + parsed.pathname };
}

export function getApplicationAvailability(job = {}, url, now = new Date()) {
  const observation = job.applicationAvailability;
  if (observation && observation.url === url && APPLICATION_STATUSES.includes(observation.status)
    && availabilityDate(observation.checkedAt)) {
    if (observation.vacancyState === 'closed') {
      return { ...observation, status: 'unavailable', reason: APPLICATION_CLOSED_MESSAGE };
    }
    if (observation.reasonCode?.startsWith('vacancy_')) {
      // An inconclusive check keeps the original application link usable.
      return { ...observation, status: 'available', reason: null };
    }
    const nextCheckAt = availabilityDate(observation.nextCheckAt)
      || new Date(availabilityDate(observation.checkedAt).getTime() + APPLICATION_SUCCESS_TTL_MS);
    if (observation.status === 'available' && nextCheckAt <= now) {
      return { ...observation, status: 'unverified', reasonCode: 'verification_stale',
        reason: APPLICATION_UNVERIFIED_MESSAGE };
    }
    return observation;
  }
  if (adrenalinPortal(url) || job.applicationUrlIsGeneric === true
    || (observation && !observation.reasonCode?.startsWith('vacancy_'))) {
    return { status: 'unverified', reasonCode: 'application_unverified',
      reason: APPLICATION_UNVERIFIED_MESSAGE };
  }
  return null;
}

export function applicationAvailabilityPatch(job = {}, existing = {}) {
  const incoming = job.applicationAvailability;
  if (!incoming || !APPLICATION_STATUSES.includes(incoming.status)
    || !safeSourceUrl(incoming.url) || !availabilityDate(incoming.checkedAt)) return {};
  const previous = existing.applicationAvailability?.url === incoming.url ? existing.applicationAvailability : null;
  const checkedAt = availabilityDate(incoming.checkedAt);
  if (previous && availabilityDate(previous.checkedAt) >= checkedAt) return { applicationAvailability: previous };
  const successful = incoming.status === 'available';
  const verifiedDates = [successful ? checkedAt : null,
    availabilityDate(incoming.lastVerifiedAt), availabilityDate(previous?.lastVerifiedAt)].filter(Boolean);
  const lastVerifiedAt = verifiedDates.length ? new Date(Math.max(...verifiedDates.map(date => date.getTime()))) : null;
  const failureCount = successful ? 0 : Math.max(1, Number(incoming.failureCount) || 1, (Number(previous?.failureCount) || 0) + 1);
  const delay = successful ? APPLICATION_SUCCESS_TTL_MS
    : APPLICATION_RETRY_DELAYS[Math.min(failureCount - 1, APPLICATION_RETRY_DELAYS.length - 1)];
  const vacancyState = incoming.vacancyState || previous?.vacancyState;
  return { applicationAvailability: { ...incoming, checkedAt, lastVerifiedAt, failureCount,
    ...(['open', 'closed'].includes(vacancyState) ? { vacancyState } : {}),
    nextCheckAt: new Date(checkedAt.getTime() + delay) } };
}

export function applicationRetryAt(job, now = new Date()) {
  const next = availabilityDate(job.applicationAvailability?.nextCheckAt);
  return next > now ? next : new Date(now.getTime() + 15 * 60_000);
}

export function isApplicationPromotionEligible(job = {}, now = new Date()) {
  if (job.sourceAvailability?.state === 'closed' || (job.status && job.status !== 'active')) return false;
  const url = resolveApplicationAvailabilityUrl(job, job.applyUrl || job.sourceUrl);
  const observation = getApplicationAvailability(job, url, now);
  if (observation) return observation.status === 'available';
  if (job.applicationStatus) return job.applicationStatus === 'available';
  const workdayCheckedAt = availabilityDate(job.workdayApplicationStatusCheckedAt);
  return !(workdayCheckedAt && now.getTime() - workdayCheckedAt.getTime() <= 30 * 60_000
    && ['temporarily_unavailable', 'unavailable'].includes(job.workdayApplicationStatus));
}

export function applicationAvailabilityUpdate(job, filter) {
  const incoming = applicationAvailabilityPatch(job).applicationAvailability;
  if (!incoming) return null;
  const literal = value => ({ $literal: value });
  const sameUrl = { $eq: ['$applicationAvailability.url', literal(incoming.url)] };
  const successful = incoming.status === 'available';
  const previousVerifiedAt = { $cond: [sameUrl, { $ifNull: [
    '$applicationAvailability.lastVerifiedAt',
    { $cond: [{ $eq: ['$applicationAvailability.status', 'available'] }, '$applicationAvailability.checkedAt', null] },
  ] }, null] };
  const failureCount = successful ? 0 : { $max: [incoming.failureCount,
    { $add: [{ $cond: [sameUrl, { $ifNull: ['$applicationAvailability.failureCount', 0] }, 0] }, 1] }] };
  const delay = successful ? APPLICATION_SUCCESS_TTL_MS : { $switch: { branches: [
    { case: { $lte: [failureCount, 1] }, then: APPLICATION_RETRY_DELAYS[0] },
    { case: { $lte: [failureCount, 2] }, then: APPLICATION_RETRY_DELAYS[1] },
  ], default: APPLICATION_RETRY_DELAYS[2] } };
  const newer = { $or: [{ $not: [sameUrl] },
    { $ne: [{ $type: '$applicationAvailability.checkedAt' }, 'date'] },
    { $lt: ['$applicationAvailability.checkedAt', literal(incoming.checkedAt)] }] };
  const vacancyState = incoming.vacancyState ? { vacancyState: literal(incoming.vacancyState) } : {
    $cond: [{ $and: [sameUrl, { $in: [{ $ifNull: ['$applicationAvailability.vacancyState', ''] }, ['open', 'closed']] }] },
      { vacancyState: '$applicationAvailability.vacancyState' }, {}],
  };
  return { updateOne: { filter, update: [{ $set: { applicationAvailability: { $cond: [newer,
    { $mergeObjects: [literal(incoming), vacancyState, {
      failureCount,
      lastVerifiedAt: { $max: [literal(incoming.lastVerifiedAt), previousVerifiedAt] },
      nextCheckAt: { $add: [literal(incoming.checkedAt), delay] },
    }] }, '$applicationAvailability'] } } }], upsert: false, timestamps: false } };
}
