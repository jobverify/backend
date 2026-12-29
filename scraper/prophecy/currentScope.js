import { isDeepStrictEqual } from 'node:util'

import { createNativeGreenhouseScraper } from '../../scraper-support/native-sources/declaredGreenhouse/nativeCareers.js'
import { mergeDefinedNativeOptions } from '../../scraper-support/native-sources/declaredGreenhouse/runtimeControls.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence, readSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

function publishedScope(post) {
  if (!post?.sourceCurrentNativePostingIdentityQualified || !post.sourceNativeDetailQualified || post.sourceNativeCountryConflict) return null
  if (post.sourceNativePostKind === 'prospect') {
    return /\btalent community\b/i.test(post.title)
      && /\bif none of our current openings match your skills\b/i.test(post.jobDescription) ? { kind: 'prospect' } : null
  }
  if (post.sourceNativePostKind !== 'job' || typeof post.country !== 'string' || post.sourceNativeCountries?.length !== 1) return null
  // The native location parser preserves Remote as an unresolved token in this
  // exact compound label. The complete label itself explicitly limits it to the U.S.
  if (post.sourceCountryScopeUnresolved && !(post.country === 'United States'
    && /^United States,\s*Remote$/i.test(post.sourceNativeListingRecord?.location?.name))) return null
  return { kind: 'job', country: post.country }
}

export function qualifyProphecyBoard(audit, selectedJobs) {
  const { opening, closing, observations, observationHistory } = audit
  if (!opening?.qualified || !closing?.qualified || !opening.nativeDepartmentHierarchyQualified
    || !closing.nativeDepartmentHierarchyQualified || audit.countryFilter !== 'India'
    || !isDeepStrictEqual(new Set(opening.nativePostIds), new Set(closing.nativePostIds))
    || observations.length !== closing.nativePostIds.length || observationHistory.length !== observations.length) return null

  const prior = new Map(observationHistory.map(pair => [String(pair.postId), pair.earlier]))
  const expected = new Set(selectedJobs.filter(job => job.country === 'India').map(job => String(job.jobId)))
  const worksiteProofs = []
  for (const post of observations) {
    const scope = publishedScope(post)
    if (!scope || !isDeepStrictEqual(scope, publishedScope(prior.get(post.jobId)))
      || (scope.country === 'India') !== expected.has(post.jobId)) return null
    worksiteProofs.push({ id: post.jobId, ...scope })
  }
  return { worksiteProofs, configuredVacancies: worksiteProofs.filter(role => role.kind === 'job').length,
    configuredIndiaVacancies: worksiteProofs.filter(role => role.country === 'India').length,
    companyGlobalTotal: null, companyIndiaTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false }
}

export function createCurrentProphecyScraper(profile, defaults = {}) {
  const current = { ...profile, publicDepartmentIndexURL: profile.declaration.literalPublicURI, departmentIndexVacanciesOnly: true }
  return { async run(passed = {}) {
    const options = mergeDefinedNativeOptions(defaults, passed)
    if (options.fetchPage || options.fetchJson || options.fetchText) return createNativeGreenhouseScraper(profile, defaults).run(passed)

    const { fetchImpl = globalThis.fetch } = options
    const accessStop = new AbortController()
    const signal = AbortSignal.any([accessStop.signal, ...(options.signal ? [options.signal] : [])])
    const jobs = await createNativeGreenhouseScraper(current, defaults).run({ ...options, signal,
      fetchImpl: async (url, init) => {
        const reply = await fetchImpl(url, { ...init, credentials: 'omit' })
        if (isHttpAccessChallenge(reply) || [401, 403, 406, 407, 429, 451].includes(reply.status)) {
          const error = Object.assign(buildHttpError(reply, url), { abortRetries: true, lifecycleCleanupAllowed: false })
          void Promise.resolve(reply.body?.cancel?.()).catch(() => {})
          accessStop.abort(error)
          throw error
        }
        return reply
      },
    })
    const scope = qualifyProphecyBoard(jobs.sourceAudit, jobs)
    if (!scope) return jobs

    const indiaJobs = jobs.filter(job => job.country === 'India')
    Object.defineProperties(indiaJobs, { sourceAudit: { value: jobs.sourceAudit },
      nativeCollectionEvidence: { value: { ...scope, source: current.source } } })
    attachSourceObservationEvidence(indiaJobs, readSourceObservationEvidence(jobs, current.source))
    return attachInventoryEvidence(indiaJobs, { ...readInventoryEvidence(jobs), status: 'complete-inventory', firstParty: true,
      listingComplete: true, reportedTotal: scope.configuredVacancies, indiaFacetCount: scope.configuredIndiaVacancies,
      lifecycleCleanupAllowed: false, reason: 'Complete Prophecy vacancies matched between the official departments and native Greenhouse feed.' })
  } }
}
