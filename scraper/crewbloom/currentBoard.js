import { setTimeout as delay } from 'node:timers/promises'
import { isDeepStrictEqual } from 'node:util'
import { boundedDeclaredPublicRead } from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createEmployerBoundWorkableScraper } from '../../scraper-support/utils/workableEmployerInventory.js'

export const RECRUITING_PAGE = 'https://crewbloom.com/roles/'
export const WORKABLE_BOARD = 'https://apply.workable.com/crewbloom/'

const media = { html: 'text/html', json: 'application/json' }
const pauseMs = 1700
const employmentTypes = { full: 'Full-time', part: 'Part-time', contract: 'Contract', temporary: 'Temporary', internship: 'Internship' }
const gap = message => Object.assign(new Error(`CrewBloom public recruiting board: ${message}`), {
  failureKind: 'coverage_gap', softFailure: true, abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
})

function createPublicReader(fetchImpl, callerSignal) {
  const signal = AbortSignal.any([AbortSignal.timeout(120_000), ...(callerSignal ? [callerSignal] : [])])
  const nextRequest = new Map()
  let reads = 0

  return async (url, kind, request = { method: 'GET' }) => {
    signal.throwIfAborted()
    if (reads >= 80) throw gap('The public read limit was reached.')
    const host = new URL(url).hostname
    const wait = (nextRequest.get(host) ?? 0) - Date.now()
    if (wait > 0) await delay(wait, undefined, { signal })
    nextRequest.set(host, Date.now() + pauseMs)
    reads++

    const receipt = await boundedDeclaredPublicRead(url, {
      request, signal, overflowError: gap('A publisher response exceeded the size limit.'),
      fetchImpl: async (address, init) => {
        const response = await fetchImpl(address, {
          ...init, credentials: 'omit', cache: 'no-store', headers: {
            'User-Agent': init.headers['User-Agent'], Accept: media[kind],
            ...(request.method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
          },
        })
        await requireNativeHttpResponse(response, address, { context: 'CrewBloom public recruiting board',
          signal: init.signal, callerSignal })
        return response
      },
    })
    if (receipt.headers['content-type']?.split(';')[0].trim().toLowerCase() !== media[kind]) {
      throw gap('A public response returned an unexpected content type.')
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(receipt.bodyBase64, 'base64'))
  }
}

function verifyRecruitingPage(html) {
  const document = readNativeDocument(html)
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  if (canonical.length !== 1 || canonical[0].attrs.href !== RECRUITING_PAGE ||
    document.nodes(node => node.tag === 'base').length) throw gap('The recruiting page identity changed.')
}

function roleKind(detail) {
  const description = extractActiveDescription(detail.description) || ''
  const departments = Array.isArray(detail.department) ? detail.department : [detail.department]
  if (/\btalent (?:pool|community)\b/i.test(detail.title) &&
    /\bfuture (?:roles|opportunities|remote career opportunities)\b/i.test(description)) return 'talent-intake'
  if (departments.includes('CLIENT-BASED') || /\bon behalf of (?:a|our) client\b/i.test(description)) return 'client-placement'
  if (departments.includes('INTERNAL') || /\bCrewBloom (?:is (?:looking for|seeking|hiring)|seeks)\b/i.test(description)) {
    return 'direct-hiring'
  }
  return 'unverified-hiring-employer'
}

const outsideDirectHiring = kind => kind === 'client-placement' || kind === 'talent-intake'
const outsideIndia = record => record.locations.length > 0 && record.locations.every(location => location.countryCode !== 'IN')

export async function runCurrentBoard(profile, options, nativeRequest) {
  const { signal, fetchImpl = globalThis.fetch } = options
  const maxJobs = options.maxJobs ?? 0
  if (!Number.isSafeInteger(maxJobs) || maxJobs < 0) throw gap('The output limit is invalid.')
  const read = createPublicReader(fetchImpl, signal)
  const source = createEmployerBoundWorkableScraper({
    ...profile, careersUrl: RECRUITING_PAGE, careersViewportWidth: 1440, retainNativeCollectionEvidence: true,
    excludeFromWorksiteScope: (record, detail) => outsideIndia(record) || Boolean(detail && outsideDirectHiring(roleKind(detail))),
  })
  const collected = await source.run({ ...options, maxJobs: 0,
    fetchPage: async url => {
      if (url !== RECRUITING_PAGE) throw gap('The requested recruiting page is outside the source.')
      const html = await read(url, 'html')
      verifyRecruitingPage(html)
      return { status: 200, url, html }
    },
    fetchJson: async (url, init) => {
      const native = nativeRequest(url, init)
      return JSON.parse(await read(native.url, 'json', {
        method: native.options.method ?? 'GET', ...(native.options.body ? { body: native.options.body } : {}),
      }))
    },
  })
  const audit = collected.nativeCollectionEvidence
  const openingDetails = new Map(audit.opening.details.map(detail => [detail.shortcode, detail]))
  const closingDetails = new Map(audit.closing.details.map(detail => [detail.shortcode, detail]))
  const direct = [], holds = [], exclusions = []
  const excludedIds = new Set()
  for (const [id, detail] of closingDetails) {
    const kind = roleKind(detail)
    if (outsideDirectHiring(kind) && isDeepStrictEqual(openingDetails.get(id), detail)) {
      excludedIds.add(id)
      exclusions.push({ id, title: detail.title, reason: kind })
    }
  }
  for (const job of collected) {
    if (excludedIds.has(job.jobId)) continue
    const detail = closingDetails.get(job.jobId)
    const kind = roleKind(detail)
    if (kind !== 'direct-hiring' || !job.postingDate) {
      holds.push({ id: job.jobId, title: job.title, reason: kind === 'direct-hiring' ? 'publication-date-unavailable' : kind,
        locations: detail.locations.filter(location => location.countryCode === 'IN' && location.hidden === false) })
      continue
    }
    const requisitionId = typeof detail.code === 'string' ? detail.code.trim() || null : null
    direct.push({ ...job, requisitionId, employmentType: employmentTypes[detail.type] ?? null,
      sourceNativeRecord: detail, sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false })
  }
  for (const detail of closingDetails.values()) {
    if (excludedIds.has(detail.shortcode)) continue
    const earlier = openingDetails.get(detail.shortcode)
    if (earlier && [earlier, detail].every(record => record.locations?.some(location =>
      location.countryCode === 'IN' && location.hidden !== false))) {
      holds.push({ id: detail.shortcode, title: detail.title, reason: 'india-location-hidden' })
    }
  }
  const jobs = maxJobs ? direct.slice(0, maxJobs) : direct
  const evidence = readInventoryEvidence(collected)
  const complete = evidence.listingComplete && holds.length === 0 && jobs.length === direct.length
  for (const job of jobs) job.sourceListingComplete = complete
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    source: profile.source, publicBoard: WORKABLE_BOARD,
    openingPublishedRecords: audit.opening.records.length, closingPublishedRecords: audit.closing.records.length,
    verifiedDirectIndiaRoles: direct.length, returnedIndiaRoles: jobs.length,
    hiddenForeignPostings: audit.closing.records.filter(record => outsideIndia(record)
      && record.locations.some(location => location.hidden !== false)).length,
    pairedRosterIssues: audit.reasons, holds, exclusions, configuredIndiaRosterComplete: complete,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  } })
  return attachInventoryEvidence(jobs, { ...evidence, status: complete ? evidence.status : 'coverage-gap', surface: WORKABLE_BOARD,
    listingComplete: complete, lifecycleCleanupAllowed: false, indiaFacetCount: complete ? jobs.length : null,
    reason: complete ? 'Both reads of the public Workable roster reconcile CrewBloom’s direct India vacancies.'
      : 'The public Workable roster or role details leave part of CrewBloom’s direct India inventory unverified.',
  })
}
