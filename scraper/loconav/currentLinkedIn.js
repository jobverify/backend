import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { readVerifiedEmployerLinkedInIndiaRole } from '../../scraper-support/shared/verifiedEmployerLinkedIn.js'
import { activeHead, decodeNativeEntities, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { extractLinkedinJobCards } from '../../scraper-support/utils/linkedinJobCards.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { LOCONAV_CATALOG, LOCONAV_LINKEDIN_SEARCH } from './catalog.js'

const CAREERS = LOCONAV_CATALOG.companyCareerPage
const employer = { source: LOCONAV_CATALOG.source, companyName: 'LocoNav', companyTenant: 'loconav.com', companyJobsUrl: LOCONAV_LINKEDIN_SEARCH }
const linkedinOrigins = new Set(['https://www.linkedin.com', 'https://in.linkedin.com'])
const trackingKeys = new Set(['position', 'pageNum', 'refId', 'trackingId', 'trk'])
const gap = message => Object.assign(new Error(`LocoNav careers: ${message}`), {
  source: employer.source, softFailure: true, failureKind: 'coverage_gap', abortRetries: true,
  sourceScopeComplete: false, lifecycleCleanupAllowed: false,
})

function linkedInUrl(value) {
  if (!URL.canParse(value)) return null
  const url = new URL(value)
  return linkedinOrigins.has(url.origin) && !url.username && !url.password && !url.hash ? url : null
}

function verifyPublisher(html) {
  const doc = readNativeDocument(html)
  const titles = activeHead(html).titles
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const headings = doc.nodes(node => node.tag === 'h1' && doc.text(node) === 'Build Your Career with LocoNav')
  const declared = doc.nodes(node => node.tag === 'a' && doc.text(node) === 'See Job Openings')
  if (titles.length !== 1 || titles[0] !== 'Careers | LocoNav' || canonical.length !== 1
    || canonical[0].attrs.href !== CAREERS || headings.length !== 1 || doc.nodes(node => node.tag === 'base').length
    || declared.length !== 1 || declared[0].attrs.href !== LOCONAV_LINKEDIN_SEARCH) {
    throw gap('the official careers page or its declared company search changed')
  }
}

function readSearchCards(html) {
  const doc = readNativeDocument(html, { sourceRanges: true })
  const lists = doc.nodes(node => node.tag === 'ul' && doc.hasClass(node, 'jobs-search__results-list'))
  if (!lists.length && doc.nodes(node => doc.hasClass(node, 'no-results__main-title')).length === 1) return new Map()
  const [list] = lists
  if (lists.length !== 1 || !Number.isInteger(list.sourceCloseStart) || doc.nodes(node => node.tag === 'base').length) {
    throw gap('the published LinkedIn search layout changed')
  }
  const employerCards = new Map()
  const cards = doc.nodes(node => doc.hasClass(node, 'job-search-card'), list)
  for (const card of cards) {
    const id = /^urn:li:jobPosting:(\d+)$/.exec(card.attrs['data-entity-urn'] ?? '')?.[1]
    if (!id) continue
    if (employerCards.has(id)) throw gap('the published search repeated a role identity')
    const links = doc.nodes(node => doc.hasClass(node, 'base-search-card__subtitle'), card)
      .flatMap(subtitle => doc.nodes(node => node.tag === 'a' && node.attrs.href, subtitle))
    const profile = links.length === 1 ? linkedInUrl(links[0].attrs.href) : null
    employerCards.set(id, Boolean(profile && /^\/company\/loconav\.com\/?$/.test(profile.pathname)
      && [...profile.searchParams.keys()].every(key => key === 'trk') && doc.text(links[0]) === employer.companyName))
  }
  const rows = new Map()
  for (const card of extractLinkedinJobCards(html.slice(list.sourceOpenEnd, list.sourceCloseStart))) {
    if (!employerCards.get(card.id) || decodeNativeEntities(card.company) !== employer.companyName) continue
    const url = linkedInUrl(card.href)
    if (!url || !/^\/jobs\/view\/[^/]+-\d+$/.test(url.pathname) || !url.pathname.endsWith(`-${card.id}`)
      || [...url.searchParams.keys()].some(key => !trackingKeys.has(key))) continue
    if (rows.has(card.id)) throw gap('the published search repeated a role identity')
    rows.set(card.id, { id: card.id, url: url.origin + url.pathname, title: decodeNativeEntities(card.title),
      location: decodeNativeEntities(card.location), datetime: card.datetime })
  }
  return rows
}

export async function runCurrentLocoNav({ fetchImpl = globalThis.fetch, signal, now = () => new Date().toISOString(), maxJobs } = {}) {
  signal?.throwIfAborted()
  const scrapedAt = now()
  if (!Number.isFinite(Date.parse(scrapedAt)) || maxJobs != null && (!Number.isSafeInteger(maxJobs) || maxJobs < 0)) {
    throw RangeError('Invalid LocoNav observation time or result limit')
  }
  const deadline = AbortSignal.any([AbortSignal.timeout(90_000), ...(signal ? [signal] : [])])
  const audit = { source: employer.source, handoffVerified: false, openingCards: null, closingCards: null,
    closingRosterMatched: false, accessDenial: null, responses: [], held: [],
    sourceScopeComplete: false, lifecycleCleanupAllowed: false }
  async function read(url) {
    const packet = await boundedDeclaredPublicGet(url, { signal: deadline, timeoutMs: 15000,
      overflowError: gap('the public response exceeded its size limit'),
      fetchImpl: async (target, options) => {
        const response = await fetchImpl(target, { ...options, credentials: 'omit', cache: 'no-store' })
        audit.responses.push({ url: target, responseUrl: response.url, status: response.status })
        await requireNativeHttpResponse(response, target, { context: 'LocoNav public recruiting read',
          signal: options.signal, callerSignal: signal })
        return response
      },
    })
    if (!/^text\/html(?:;|$)/i.test(packet.headers['content-type'] ?? '')) throw gap('the publisher returned an unexpected content type')
    const bytes = Buffer.from(packet.bodyBase64, 'base64')
    const html = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    if (activeHead(html).titles.some(title => /^(?:just a moment|one moment, please|access denied|request blocked|sign in)\b/i.test(title))) {
      throw Object.assign(gap('the publisher returned an access interstitial'), {
        failureKind: 'blocked_or_access_denied', httpStatus: packet.status, requestedUrl: url,
      })
    }
    audit.responses.at(-1).sha256 = createHash('sha256').update(bytes).digest('hex')
    return html
  }

  const verified = new Map()
  let opening
  try {
    verifyPublisher(await read(CAREERS))
    audit.handoffVerified = true
    opening = readSearchCards(await read(LOCONAV_LINKEDIN_SEARCH))
    audit.openingCards = opening.size
    // The declared guest search supplies a bounded snapshot. Each retained job must have its own verified detail.
    for (const row of [...opening.values()].slice(0, 25)) {
      let html
      try {
        html = await read(row.url)
      } catch (error) {
        deadline.throwIfAborted()
        if (error.requestedUrl !== row.url || error.responseUrl !== row.url || ![404, 410].includes(error.httpStatus)) throw error
        audit.held.push({ id: row.id, reason: 'public-role-unavailable', httpStatus: error.httpStatus })
        continue
      }
      try {
        const job = readVerifiedEmployerLinkedInIndiaRole(html, row, employer, scrapedAt)
        if (job) verified.set(row.id, { ...job, companyCareerPage: CAREERS, requisitionId: null, sourceDetailComplete: true,
          sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false })
      } catch (error) {
        if (!error.message?.startsWith('Verified LinkedIn ')) throw error
        audit.held.push({ id: row.id, reason: error.message })
      }
    }
    const closing = readSearchCards(await read(LOCONAV_LINKEDIN_SEARCH))
    audit.closingCards = closing.size
    audit.closingRosterMatched = isDeepStrictEqual(opening, closing)
    for (const id of verified.keys()) {
      if (isDeepStrictEqual(opening.get(id), closing.get(id))) continue
      verified.delete(id)
      audit.held.push({ id, reason: 'role-changed-in-closing-search' })
    }
  } catch (error) {
    deadline.throwIfAborted()
    if (error.failureKind !== 'blocked_or_access_denied') throw Object.assign(error, { nativeCollectionEvidence: audit })
    audit.accessDenial = { url: error.requestedUrl, status: error.httpStatus }
  }

  const jobs = [...verified.values()].slice(0, maxJobs || Infinity)
  if (opening) attachSourceObservationEvidence(jobs, { source: employer.source, recordKind: 'vacancy-rows',
    observedRecordCount: opening.size, observedVacancyCount: opening.size, sourceScopeComplete: false })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
  return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: audit.handoffVerified ? LOCONAV_LINKEDIN_SEARCH : CAREERS,
    firstParty: false, listingComplete: false, lifecycleCleanupAllowed: false, verifiedAt: scrapedAt,
    pagesFetched: audit.responses.filter(row => row.sha256).length,
    reason: audit.accessDenial ? `The public recruiting route denied access with HTTP ${audit.accessDenial.status}.`
      : 'The declared LinkedIn search provides a partial view of current employer vacancies.',
  })
}
