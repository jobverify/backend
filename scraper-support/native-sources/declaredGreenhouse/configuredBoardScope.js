import { isDeepStrictEqual } from 'node:util'

import { createNativeGreenhouseScraper } from './nativeCareers.js'
import { mergeDefinedNativeOptions } from './runtimeControls.js'
import { buildHttpError, isHttpAccessChallenge } from '../../utils/fetch.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../utils/inventoryEvidence.js'
import { attachSourceObservationEvidence, readSourceObservationEvidence } from '../../utils/sourceObservationEvidence.js'

function worksiteCountries(post, phase, resolveUnmapped, resolveWorksites) {
  if (!post?.sourceCurrentNativePostingIdentityQualified || !post.sourceNativeDetailQualified || post.sourceNativePostKind !== 'job'
    || post.sourceNativeCountryConflict || !post.sourceNativeCountries?.length) return null
  const countries = post.sourceCountryScopeUnresolved ? resolveUnmapped?.(post, phase) : new Set(post.sourceNativeCountries)
  if (!countries) return null
  return resolveWorksites ? resolveWorksites(post, countries) : countries
}

export function qualifyGreenhouseBoard(audit, jobs, resolveUnmapped, resolveWorksites) {
  if (!audit) return null
  const { opening, closing, observations, observationHistory } = audit
  if (audit.countryFilter !== 'India' || !opening?.qualified || !closing?.qualified
    || !isDeepStrictEqual(new Set(opening.nativePostIds), new Set(closing.nativePostIds))
    || observations.length !== closing.reportedNativePostCount || observations.length !== observationHistory.length) return null

  const earlier = new Map(observationHistory.map(pair => [String(pair.postId), pair.earlier]))
  const selected = new Set(jobs.filter(job => job.country === 'India').map(job => job.jobId))
  const worksiteProofs = []
  for (const post of observations) {
    const countries = worksiteCountries(post, closing, resolveUnmapped, resolveWorksites)
    if (!countries || !isDeepStrictEqual(countries, worksiteCountries(earlier.get(post.jobId), opening, resolveUnmapped, resolveWorksites))
      || countries.has('India') !== selected.has(post.jobId)) return null
    worksiteProofs.push({ id: post.jobId, countries: [...countries] })
  }
  return { worksiteProofs, configuredIndiaVacancies: worksiteProofs.filter(row => row.countries.includes('India')).length,
    companyGlobalTotal: null, companyIndiaTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false }
}

export function createCountryScopedGreenhouseScraper(profile, defaults = {}, {
  native = createNativeGreenhouseScraper(profile, defaults), resolveUnmapped, resolveWorksites,
} = {}) {
  return { name: profile.source, async run(passed = {}) {
    const options = mergeDefinedNativeOptions(defaults, passed)
    if (options.fetchPage || options.fetchJson || options.fetchText) return native.run(passed)

    const { fetchImpl = globalThis.fetch } = options
    const accessStop = new AbortController()
    const signal = AbortSignal.any([accessStop.signal, ...(options.signal ? [options.signal] : [])])
    const jobs = await native.run({ ...options, signal, fetchImpl: async (url, init) => {
      const reply = await fetchImpl(url, { ...init, credentials: 'omit' })
      if (isHttpAccessChallenge(reply) || [401, 403, 406, 407, 429, 451].includes(reply.status)) {
        const error = Object.assign(buildHttpError(reply, url), { abortRetries: true, lifecycleCleanupAllowed: false })
        void Promise.resolve(reply.body?.cancel?.()).catch(() => {})
        accessStop.abort(error)
        throw error
      }
      return reply
    } })
    const scope = qualifyGreenhouseBoard(jobs.sourceAudit, jobs, resolveUnmapped, resolveWorksites)
    if (!scope) return jobs
    const india = jobs.filter(job => job.country === 'India')
    Object.defineProperties(india, { sourceAudit: { value: jobs.sourceAudit },
      nativeCollectionEvidence: { value: { ...scope, source: profile.source }, configurable: false } })
    attachSourceObservationEvidence(india, readSourceObservationEvidence(jobs, profile.source))
    return attachInventoryEvidence(india, { ...readInventoryEvidence(jobs), status: 'complete-inventory', firstParty: true,
      listingComplete: true, reportedTotal: scope.worksiteProofs.length, indiaFacetCount: scope.configuredIndiaVacancies,
      lifecycleCleanupAllowed: false, reason: `Complete current ${profile.publisherName} public Greenhouse roster and worksite countries verified.` })
  } }
}
