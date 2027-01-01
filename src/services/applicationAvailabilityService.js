import Job from '../models/Job.js';
import { logOperationalError } from '../utils/operationalLog.js';
import { atsVacancyUrl, checkAtsVacancyAvailability } from './atsVacancyAvailability.js';
import { refreshJobDatasetSummary } from './jobDatasetSummaryService.js';
import {
  adrenalinPortal, availabilityDate, applicationAvailabilityPatch, applicationAvailabilityUpdate, resolveApplicationAvailabilityUrl,
  APPLICATION_SUCCESS_TTL_MS, APPLICATION_RETRY_DELAYS as RETRY_DELAYS,
  APPLICATION_TEMPORARY_MESSAGE, APPLICATION_UNVERIFIED_MESSAGE,
} from '../utils/applicationAvailability.js';

const normalize = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const failed = reasonCode => ({ status: 'temporarily_unavailable', reasonCode, reason: APPLICATION_TEMPORARY_MESSAGE });

export function createApplicationAvailabilityChecker({
  fetchImpl = (...args) => globalThis.fetch(...args),
  now = () => new Date(),
  timeoutMs = 8000,
  maxEntries = 128,
} = {}) {
  const portals = new Map();
  const readPortal = async portal => {
    const signal = AbortSignal.timeout(timeoutMs);
    const request = async (path, body) => {
      const response = await fetchImpl(portal.baseUrl + path, {
        method: 'POST', redirect: 'error', signal,
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ CompanyID: portal.companyId, ...body }),
      });
      if (response.status < 200 || response.status >= 300) throw new Error('portal_http_error');
      const text = await response.text();
      if (text.length > 2_000_000) throw new Error('portal_response_invalid');
      return JSON.parse(text);
    };
    try {
      // These are the public read-only calls made by the employer's own portal.
      const [landing, search, vacancies] = await Promise.all([
        request('CPLandigPage/GetLandingPage', {}),
        request('CPCreateAccount/GetSearchList', { searchText: '' }),
        request('CPVacancyDetails/GetVacancyInformationWithoutToken', { Flag: 'OP' }),
      ]);
      if ([landing, search, vacancies].some(body => body?.IsValid !== true || body.ErrorMessage)) {
        return failed('portal_api_error');
      }
      if (!Array.isArray(landing.Data?.[0]?.Header) || landing.Data[0].Header[0]?.HeaderID == null) {
        return failed('portal_configuration_error');
      }
      const rows = vacancies.Data?.[0]?.VacancyInformation;
      if (!Array.isArray(rows)) return failed('portal_response_invalid');
      return { rows };
    } catch {
      return failed('portal_request_failed');
    }
  };

  const getPortal = async portal => {
    const key = portal.baseUrl + '?CompanyID=' + portal.companyId;
    const current = portals.get(key);
    if (current && (current.pending || current.expiresAt > now().getTime())) return current.promise;
    const entry = { pending: true, expiresAt: 0 };
    entry.promise = readPortal(portal).then(result => {
      entry.pending = false;
      entry.failureCount = result.status === 'temporarily_unavailable' ? (current?.failureCount || 0) + 1 : 0;
      entry.expiresAt = now().getTime() + RETRY_DELAYS[Math.max(0, Math.min(entry.failureCount - 1, RETRY_DELAYS.length - 1))];
      entry.observation = { ...result, checkedAt: now(), failureCount: entry.failureCount };
      return entry.observation;
    });
    portals.set(key, entry);
    while (portals.size > Math.max(1, maxEntries)) portals.delete(portals.keys().next().value);
    return entry.promise;
  };

  return async function check(job) {
    const url = resolveApplicationAvailabilityUrl(job, job.applyUrl || job.sourceUrl);
    const portal = adrenalinPortal(url);
    if (!portal) return null;
    let checkedAt = now();
    const previous = job.applicationAvailability?.url === url ? job.applicationAvailability : null;
    const cached = portals.get(portal.baseUrl + '?CompanyID=' + portal.companyId)?.observation;
    if (previous && availabilityDate(previous.checkedAt) && availabilityDate(previous.nextCheckAt) > checkedAt
      && !(cached && cached.checkedAt > availabilityDate(previous.checkedAt))) return previous;
    let observation;
    let portalFailureCount = 0;
    if (!portal.companyId) {
      observation = { status: 'unverified', reasonCode: 'portal_company_missing', reason: APPLICATION_UNVERIFIED_MESSAGE };
    } else {
      const result = await getPortal(portal);
      checkedAt = result.checkedAt;
      portalFailureCount = result.failureCount;
      if (result.status) observation = result;
      else {
        const title = normalize(job.title);
        const location = normalize(job.city || job.location?.split(',')[0]);
        const matched = result.rows.find(row => row && title && normalize(row.FUNCTION_NAME) === title
          && location && (' ' + normalize(row.LOCATION_NAME) + ' ').includes(' ' + location + ' ')
          && row.JOB_REQUEST_CODE && String(row.OFFER_FILLED) === '0');
        observation = matched
          ? { status: 'available', reasonCode: 'matching_open_vacancy', reason: null }
          : { status: 'unverified', reasonCode: 'role_not_confirmed', reason: APPLICATION_UNVERIFIED_MESSAGE };
      }
    }
    const successful = observation.status === 'available';
    const failureCount = successful ? 0 : Math.max((Number(previous?.failureCount) || 0) + 1, portalFailureCount);
    return { ...observation, url, checkedAt,
      lastVerifiedAt: successful ? checkedAt : availabilityDate(previous?.lastVerifiedAt)
        || (previous?.status === 'available' ? availabilityDate(previous.checkedAt) : null),
      failureCount,
      nextCheckAt: new Date(checkedAt.getTime() + (successful ? APPLICATION_SUCCESS_TTL_MS
        : RETRY_DELAYS[Math.min(failureCount - 1, RETRY_DELAYS.length - 1)])),
    };
  };
}

export const checkApplicationAvailability = createApplicationAvailabilityChecker();

export async function refreshApplicationAvailability(job, {
  check = checkApplicationAvailability, JobModel = Job, throwOnWriteError = false,
} = {}) {
  const observation = await check(job);
  if (!observation || observation === job.applicationAvailability) return job;
  const patch = applicationAvailabilityPatch({ applicationAvailability: observation }, job);
  if (job._id) {
    try {
      const sharedFailure = observation.status === 'temporarily_unavailable' && job.applyUrl === observation.url;
      const filter = sharedFailure ? { applyUrl: job.applyUrl } : {
        _id: job._id, applyUrl: job.applyUrl ?? null, sourceUrl: job.sourceUrl ?? null,
      };
      // A shared outage must keep each role's own successful verification history.
      const persistedObservation = sharedFailure ? { ...observation, lastVerifiedAt: null } : observation;
      const operation = applicationAvailabilityUpdate({ applicationAvailability: persistedObservation }, filter).updateOne;
      const result = await JobModel[sharedFailure ? 'updateMany' : 'updateOne'](filter, operation.update, { timestamps: false }).exec();
      if (!sharedFailure && result.modifiedCount === 0) {
        const current = await JobModel.findOne({ _id: job._id }).select('applicationAvailability').lean().exec();
        if (current) return { ...job, applicationAvailability: current.applicationAvailability };
      }
    } catch (error) {
      if (throwOnWriteError) throw error;
      logOperationalError('application_availability_write', error);
    }
  }
  return { ...job, ...patch };
}

export async function recheckApplicationAvailability({
  JobModel = Job, limit = 20, now = new Date(), checkAts = checkAtsVacancyAvailability,
  checkPortal = checkApplicationAvailability, refreshSummary = refreshJobDatasetSummary,
} = {}) {
  const jobs = await JobModel.find({ status: 'active',
    $and: [
      { $or: [
        { applyUrl: /^https:\/\/hrmax\.myadrenalin\.com\/CandidateMAX\// },
        { applyUrl: atsVacancyUrl, applicationUrlIsGeneric: { $ne: true } },
        { applyUrl: { $in: [null, ''] }, sourceUrl: atsVacancyUrl, applicationUrlIsGeneric: { $ne: true } },
      ] },
      { $or: [{ 'applicationAvailability.nextCheckAt': { $lte: now } }, { 'applicationAvailability.nextCheckAt': null }] },
    ],
  }).sort({ 'applicationAvailability.nextCheckAt': 1, clickCount: -1, _id: 1 }).limit(Math.max(1, Math.min(100, limit)))
    .select('title company city location source sourceUrl applyUrl applicationUrlIsGeneric applicationAvailability').maxTimeMS(5000).lean().exec();
  const summary = { checked: jobs.length, open: 0, closed: 0, inconclusive: 0, failed: 0 };
  let visibilityChanged = false;
  for (let offset = 0; offset < jobs.length; offset += 3) {
    const batch = jobs.slice(offset, offset + 3);
    const results = await Promise.allSettled(batch.map(job => refreshApplicationAvailability(job, {
      JobModel, throwOnWriteError: true, check: atsVacancyUrl.test(job.applyUrl || job.sourceUrl) ? checkAts : checkPortal,
    })));
    for (const [index, result] of results.entries()) {
      if (result.status === 'rejected') { summary.failed++; continue; }
      const observation = result.value.applicationAvailability;
      if (observation?.status === 'available') summary.open++;
      else if (observation?.status === 'unavailable') summary.closed++;
      else summary.inconclusive++;

      const previous = batch[index].applicationAvailability;
      visibilityChanged ||= (previous?.vacancyState === 'closed') !== (observation?.vacancyState === 'closed');
    }
  }
  if (visibilityChanged) {
    try { await refreshSummary({ maxTimeMS: 5000 }); }
    catch (error) { logOperationalError('vacancy_recheck_public_totals', error); }
  }
  return summary;
}
