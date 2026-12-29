import { isDeepStrictEqual } from 'node:util'

import { createPublicLeverSource } from '../../scraper-support/native-sources/publicLeverChannels/nativeCareers.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

function postedCountries(role) {
  const geography = role?.sourceNativeCountryEvidence
  if (!role?.sourceCurrentNativePostingIdentityQualified || !role.sourceNativeDetailQualified || role.sourceNativeCountryConflict
    || geography?.unresolved !== false || !role.sourceNativeCountries?.length) return null
  return new Set(role.sourceNativeCountries)
}

export function qualifyVgsBoard(audit, jobs) {
  if (!audit) return null
  const { opening, closing, observations, observationHistory } = audit
  if (audit.countryFilter !== 'India' || !opening?.qualified || !closing?.qualified
    || !opening.nativeEmbedRecordedBytesMatch || !closing.nativeEmbedRecordedBytesMatch
    || !opening.nativeGroupedCollectionComplete || !closing.nativeGroupedCollectionComplete
    || !isDeepStrictEqual(new Set(opening.nativePostIds), new Set(closing.nativePostIds))
    || observations.length !== closing.nativePostIds.length || observationHistory.length !== observations.length) return null

  const previous = new Map(observationHistory.map(pair => [pair.id, pair.earlier]))
  const selected = new Set(jobs.map(job => job.jobId))
  const worksiteProofs = []
  for (const role of observations) {
    const countries = postedCountries(role)
    if (!countries || !isDeepStrictEqual(countries, postedCountries(previous.get(role.jobId)))
      || countries.has('India') !== selected.has(role.jobId)) return null
    worksiteProofs.push({ id: role.jobId, countries: [...countries] })
  }
  return { worksiteProofs, configuredIndiaVacancies: worksiteProofs.filter(role => role.countries.includes('India')).length,
    companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false, sourceScopeComplete: false }
}

export function createCurrentVgsScraper(profile, defaults = {}) {
  const native = createPublicLeverSource(profile, defaults)
  return { name: profile.source, async run(passed = {}) {
    const options = { ...defaults, ...passed }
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
    const scope = qualifyVgsBoard(jobs.sourceAudit, jobs)
    if (!scope) return jobs
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { ...scope, source: profile.source }, configurable: true })
    return attachInventoryEvidence(jobs, { ...readInventoryEvidence(jobs), status: 'complete-inventory', firstParty: true,
      listingComplete: true, lifecycleCleanupAllowed: false, reportedTotal: scope.worksiteProofs.length, indiaFacetCount: scope.configuredIndiaVacancies,
      reason: 'Complete current VGS Lever board, grouped roster and worksite countries verified.' })
  } }
}
