import { currentVacancy } from '../jobVerification/engine.js';
import { atsIdentity, sameVacancyUrl } from '../jobVerification/urls.js';
import { APPLICATION_CLOSED_MESSAGE, resolveApplicationAvailabilityUrl } from '../utils/applicationAvailability.js';

const leverId = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
export const atsVacancyUrl = new RegExp(
  `^https://(?:(?:job-)?boards(?:\\.eu)?\\.greenhouse\\.io/[\\w-]+/jobs/[0-9]+|jobs(?:\\.eu)?\\.lever\\.co/[\\w-]+/${leverId})(?:/apply)?/?(?:[?#]|$)`,
  'i',
);

export async function checkAtsVacancyAvailability(job, {
  verify = currentVacancy, now = () => new Date(),
} = {}) {
  const url = resolveApplicationAvailabilityUrl(job, job.applyUrl || job.sourceUrl);
  if (job.applicationUrlIsGeneric || !atsVacancyUrl.test(url || '') || !atsIdentity(url)) return null;

  const sourceMatches = !atsIdentity(job.sourceUrl) || sameVacancyUrl(job.sourceUrl, url);
  let result;
  if (sourceMatches) {
    try { result = await verify(job, url); } catch { /* A failed request is an inconclusive observation. */ }
  }

  const checkedAt = now();
  if (result?.proven && result.available === 'open') {
    return { url, checkedAt, status: 'available', reasonCode: 'vacancy_open', vacancyState: 'open', reason: null };
  }
  if (result?.proven && result.available === 'closed') {
    const previous = job.applicationAvailability;
    const samePosting = previous?.url === url;
    if (samePosting && (previous.reasonCode === 'vacancy_missing' || previous.vacancyState === 'closed')) {
      return { url, checkedAt, status: 'unavailable', reasonCode: 'vacancy_closed', vacancyState: 'closed', reason: APPLICATION_CLOSED_MESSAGE };
    }
    return { url, checkedAt, status: 'unverified', reasonCode: 'vacancy_missing' };
  }
  return { url, checkedAt, status: 'unverified', reasonCode: 'vacancy_unconfirmed' };
}
