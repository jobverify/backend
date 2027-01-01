import { setTimeout as delay } from 'node:timers/promises'
import { createFirstPartyHTMLScraper } from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import { runApiPortalScraper } from '../../scraper-support/apiPortal/engine.js'
import { expandApiPortalProviderTemplate } from '../../scraper-support/providers/apiPortalTemplates.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { requireNative } from '../../scraper-support/shared/nativeJobPosting.js'
import { createSourceConfig, SOURCE, COMPANY, ORIGIN, BOARD, searchURL, worksiteCountry } from './parser.js'

export function collect(options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  let nextBoardRead = 0
  let accessFailure = null
  const scraper = createFirstPartyHTMLScraper(createSourceConfig(options))
  return scraper.collect({ ...options, async fetchImpl(url, request) {
    if (accessFailure) throw accessFailure
    // Both full listing passes use the same sequential request spacing.
    if (new URL(url).origin === ORIGIN) {
      const wait = nextBoardRead - performance.now()
      if (wait > 0) await delay(wait, undefined, { signal: request.signal })
      nextBoardRead = performance.now() + 800
    }
    const response = await fetchImpl(url, request)
    if ([401, 403, 429, 451].includes(response.status) || isHttpAccessChallenge(response)) {
      accessFailure = Object.assign(new Error('Fluor’s public publisher stopped accepting inventory requests.'), {
        code: 'FLUOR_PUBLIC_ACCESS_UNAVAILABLE', httpStatus: response.status, abortRetries: true,
      })
    }
    return response
  } })
}

export async function runNative(options = {}) {
  const result = await collect(options)
  options.signal?.throwIfAborted()
  if (!result.jobs.length && result.failures.length) throw Object.assign(Error('Fluor native collection incomplete; cleanup forbidden'), {
    name: 'NativeHTMLIncompleteError', code: 'NATIVE_HTML_INCOMPLETE', nativeEvidence: result })
  const byID = new Map(result.jobs.map(fact => [fact.id, fact]))
  const records = result.jobs.map(fact => ({ ...fact.nativeDetail, verifiedIndiaLocation: fact.indiaLocations.map(v => v.location).join(' / ') }))
  // Reuse the shared Eightfold mapper against the already fetched, validated
  // India subset. These local replay responses make no additional HTTP calls.
  const provider = expandApiPortalProviderTemplate({ source: SOURCE, companyName: COMPANY, companyCareerPage: BOARD, countryFilter: 'India', atsPlatform: 'eightfold',
    template: 'eightfold', templateOptions: { host: new URL(ORIGIN).hostname, domain: 'fluor.com' }, config: {
      pagination: { strategy: 'single-page' }, mapping: { location: 'verifiedIndiaLocation', applyUrl: { path: 'data', valuePath: 'verifiedApplyURL' } },
      detail: { concurrency: 2 },
    } })
  const mapped = await runApiPortalScraper({ provider, fetchJson: async url => {
    const parsed = new URL(url)
    if (parsed.pathname === '/api/pcsx/search') return { data: { positions: records, count: records.length } }
    requireNative(parsed.pathname === '/api/pcsx/position_details', 'Unexpected local Eightfold replay endpoint')
    const fact = byID.get(parsed.searchParams.get('position_id'))
    requireNative(fact, 'Unobserved local Eightfold role replay')
    return { data: { ...fact.nativeDetail, verifiedApplyURL: fact.nativeApplicationURL } }
  } })
  requireNative(mapped.length === records.length, 'Shared mapper dropped a validated Fluor role')
  const unresolvedWorksites = [...new Set(result.listingRecords.flatMap(row => row.locations.filter(label => !worksiteCountry(label))))]
  const complete = result.handoffVerified === true && result.listingPaginationComplete && result.closingInventoryMatches === true
    && result.failures.length === 0 && result.listingRecords.length === result.observedListingCount
    && result.candidateDetails === mapped.length && unresolvedWorksites.length === 0
  result.verifiedZeroInventory = complete && mapped.length === 0
  const { jobs: details, retainedResponses, listingRecords, unknownRawFailures, ...summary } = result
  const compact = { ...summary, extractedDetailJobs: details.length, listingRecordCount: listingRecords.length, unknownRawFailureCount: unknownRawFailures.length,
    fullBatchEvidenceOnFirstExtractedJob: true, retainedResponses: retainedResponses.map(({ url, status, bodyBytes, bodySHA256, requestedAt, completedAt }) => ({ url, status, bodyBytes, bodySHA256, requestedAt, completedAt })) }
  const jobs = mapped.map((job, index) => {
    const fact = byID.get(String(job.jobId)), native = fact.nativeDetail
    requireNative(job.applyUrl === fact.nativeApplicationURL && job.sourceUrl === fact.sourceURL, 'Shared mapper changed native role/application identity')
    const cities = [...new Set(fact.indiaLocations.map(v => v.city).filter(Boolean))]
    return { ...job, jobId: fact.id, requisitionId: native.displayJobId, city: cities.length === 1 && fact.indiaLocations.every(v => v.city) ? cities[0] : null,
      locations: fact.indiaLocations.map(v => v.location), country: 'India',
      postingDate: new Date(native.postedTs * 1000).toISOString(), closingDate: null,
      remoteStatus: { onsite: 'On-site', hybrid: 'Hybrid', remote: 'Remote' }[native.workLocationOption] || null,
      jobDescription: native.jobDescription, sourceDescription: native.jobDescription,
      nativePostedTs: native.postedTs, nativeCreationTs: native.creationTs ?? null,
      nativeListingUpdatedTs: fact.nativeListingRecord.rawNative.t_update ?? null, nativeListingCreatedTs: fact.nativeListingRecord.rawNative.t_create ?? null,
      nativeStandardizedLocations: native.standardizedLocations, nativeLocationLabels: native.locations,
      nativeFacts: fact, nativeApplicationURL: fact.nativeApplicationURL, applicationsVisited: false,
      firstEverPublication: null, legalEmployer: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
      sourceListingComplete: complete, sourceDetailComplete: true, sourceDetailStatus: 'complete',
      nativeCollectionEvidence: index === 0 ? result : compact }
  })
  Object.defineProperty(jobs, Symbol.for('jobverify.native-html-evidence'), { value: result })
  attachSourceObservationEvidence(jobs, { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: listingRecords.length,
    observedVacancyCount: listingRecords.length, sourceScopeComplete: false })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { ...jobs.nativeCollectionEvidence,
    verifiedIndiaDetails: jobs.length, fullClosingRosterMatched: result.closingInventoryMatches === true,
    unresolvedWorksites, lifecycleCleanupAllowed: false } })
  return attachInventoryEvidence(jobs, { status: complete ? (jobs.length ? 'complete-inventory' : 'verified-empty') : 'coverage-gap',
    surface: searchURL(0), firstParty: result.handoffVerified === true, listingComplete: complete,
    lifecycleCleanupAllowed: false, pagesFetched: retainedResponses.length,
    reportedTotal: result.verifiedZeroInventory ? 0 : result.nativeReportedTotal, indiaFacetCount: complete ? jobs.length : null,
    verifiedAt: complete ? (options.now?.() ?? new Date().toISOString()) : null,
    reason: complete ? 'Fluor’s complete public listings and India role details match the closing inventory.'
      : unresolvedWorksites.length ? 'Some Fluor listing worksites lack a verified country.'
        : 'Fluor’s public roster or India role details could not be fully reconciled.' })
}
