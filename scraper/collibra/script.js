import { isDeepStrictEqual } from 'node:util'

import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createBoundedPublicCareerTransport } from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import { buildHttpError } from '../../scraper-support/utils/fetch.js'
import { greenhouseLocationLabels, hasUnhandledGreenhouseGeography, NATIVE_INDIA_LOCATION } from '../../scraper-support/utils/greenhouseLocations.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createPublishingGapAtsScraper, publicAtsInventoryError } from '../../scraper-support/utils/publishingGapAts.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

export const SOURCE = 'collibra'
export const CAREERS_URL = 'https://www.collibra.com/company/careers'
export const FEED_URL = 'https://boards-api.greenhouse.io/v1/boards/collibra/jobs?content=true'
const BOARD_DECLARATION = 'https://boards.greenhouse.io/embed/job_board/js?for=collibra'
const BRAND = 'Collibra'
const ORIGIN = new URL(CAREERS_URL).origin
const PUBLIC_TITLE = 'Collibra Careers: Powering Possibility Through Data and AI | Collibra'
const ACCESS_LOCATION = /\/(?:authwall|checkpoint|login|sign-in|signin|sso)(?:[/?#]|$)/i
const norm = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const fail = message => firstPartyFailure(SOURCE, message, { failureKind: 'coverage_gap', sourceScopeComplete: false })
const need = (condition, message) => { if (!condition) throw fail(message) }

function roleLink(value, allowLegacy = false) {
  if (typeof value !== 'string' || !URL.canParse(value, CAREERS_URL)) return null
  const url = new URL(value, CAREERS_URL)
  const id = /^\?gh_jid=([1-9]\d{0,14})$/.exec(url.search)?.[1]
  if (!id || url.origin !== ORIGIN || url.username || url.password || url.hash) return null
  const canonical = `/company/careers/jobs/${id}`
  const legacy = '/us/en/company/careers/job-listing/'
  return url.pathname === canonical || allowLegacy && url.pathname === legacy ? { id, url: url.href } : null
}

function documentAt(html, title, url) {
  const document = readNativeDocument(html)
  const titles = activeHead(html).titles
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  need(titles.length === 1 && titles[0] === title && canonicals.length === 1 && canonicals[0].attrs.href === url
    && !document.nodes(node => node.tag === 'base').length, 'Current Collibra publisher identity changed')
  return document
}

function publisherRoster(html) {
  const document = documentAt(html, PUBLIC_TITLE, CAREERS_URL)
  const opening = document.nodes(node => /^h[1-6]$/.test(node.tag) && document.text(node) === 'Current job openings')
  const cards = document.nodes(node => document.hasClass(node, 'job-card'))
  need(opening.length === 1 && cards.length > 0 && cards.length <= 80, 'Current Collibra openings section changed')
  const roles = new Map()
  for (const card of cards) {
    const titles = document.nodes(node => document.hasClass(node, 'job-card__title'), card)
    const actions = document.nodes(node => node.tag === 'a' && /^Apply in /.test(document.text(node)), card)
    need(titles.length === 1 && document.text(titles[0]) && actions.length > 0, 'The Collibra card lost a title or role link')
    for (const action of actions) {
      const link = roleLink(action.attrs.href)
      const worksite = norm(document.text(action).slice('Apply in '.length))
      need(link && worksite && !roles.has(link.id), 'The Collibra card has an ambiguous posting or worksite')
      roles.set(link.id, { ...link, title: document.text(titles[0]), worksite })
    }
  }
  return roles
}

function verifyRole(html, role) {
  const document = documentAt(html, `${role.title} | ${BRAND}`, role.url)
  const locations = document.nodes(node => document.hasClass(node, 'navigation-breadcrumb--bold') && document.text(node) === role.worksite)
  const providers = document.nodes(node => node.tag === 'script' && typeof node.attrs.src === 'string'
    && /^https:\/\/(?:boards|job-boards)\.greenhouse\.io\//.test(node.attrs.src))
  const application = document.nodes(node => node.attrs.id === 'grnhse_app')
  need(locations.length === 1 && providers.length === 1 && providers[0].attrs.src === BOARD_DECLARATION
    && application.length === 1 && application[0].attrs['data-job-id'] === role.id,
  'The Collibra role lost its authored worksite, board binding or same-post application declaration')
}

const worksitePatterns = [
  ['United States', /^(?:Remote|[\p{L} .'-]+, [\p{L} .'-]+), USA$/u],
  ['Australia', /^Remote, Australia$/], ['Belgium', /^Brussels, Belgium$/], ['Czech Republic', /^Prague, Czech Republic$/],
  ['United Kingdom', /^London, United Kingdom$/], ['Singapore', /^Remote, Singapore$/],
  ['United Arab Emirates', /^Remote, Dubai UAE$/], ['India', /^(?:[\p{L} .'-]+, )?India$/u],
]
const officeCountries = new Map([
  ['New York City', 'United States'], ['Raleigh', 'United States'], ['Remote - US', 'United States'], ['Remote - Australia', 'Australia'],
  ['Brussels', 'Belgium'], ['Prague', 'Czech Republic'], ['London', 'United Kingdom'], ['Remote - Singapore', 'Singapore'],
  ['Remote - UAE', 'United Arab Emirates'], ['India', 'India'], ['Remote - India', 'India'],
])

function matchNative(payload, publisher) {
  need(!publicAtsInventoryError(payload) && !publicAtsInventoryError(payload?.meta) && Array.isArray(payload?.jobs)
    && payload.meta?.total === publisher.size && payload.jobs.length === publisher.size && payload.hasMore !== true
    && payload.meta.hasMore !== true && !payload.next && !payload.meta.next, 'The Collibra publisher and native posting counts differ')
  const roles = new Map()
  for (const native of payload.jobs) {
    const link = roleLink(native?.absolute_url, true)
    const role = publisher.get(link?.id)
    need(role && Number.isSafeInteger(native.id) && String(native.id) === role.id && !roles.has(role.id)
      && Number.isSafeInteger(native.internal_job_id) && native.internal_job_id > 0 && native.company_name === BRAND
      && native.isListed !== false && norm(native.title) === role.title && norm(native.location?.name) === role.worksite,
    'The Collibra employer and Greenhouse posting identity or authored worksite differs')
    const worksites = role.worksite.split(';').map(norm)
    const countries = [...new Set(worksites.map(label => worksitePatterns.find(([, pattern]) => pattern.test(label))?.[0]))]
    const office = Array.isArray(native.offices) && native.offices.length === 1 ? native.offices[0] : null
    const officeName = norm(office?.name), officeLabel = norm(office?.location || officeName)
    const officeCountry = officeCountries.get(officeName)
    const reviewedBrusselsAssignment = officeName === 'Brussels' && countries.length === 1 && countries[0] === 'Czech Republic'
    need(countries.length > 0 && countries.every(Boolean) && (!NATIVE_INDIA_LOCATION.test(role.worksite) || countries.includes('India'))
      && (countries.includes(officeCountry) || reviewedBrusselsAssignment) && officeLabel === officeName
      && !hasUnhandledGreenhouseGeography(native) && greenhouseLocationLabels(native).map(norm)
        .every(label => [officeName, ...worksites, ...countries].includes(label)), `A current Collibra worksite or office is unresolved (${role.id})`)
    roles.set(role.id, { ...role, countries, nativeOffice: officeName, nativeOfficeCountry: officeCountry,
      nativeRoleUrl: link.url, nativeInternalJobId: native.internal_job_id,
      requiresDetail: reviewedBrusselsAssignment || countries.length > 1 || countries.includes('United Arab Emirates') || countries.includes('India') })
  }
  return roles
}

export async function run(options = {}) {
  need(!options.fetchText && !options.fetchJson && !options.fetchPage, 'Original HTTP responses are required for current Collibra evidence')
  const request = options.fetchImpl ?? globalThis.fetch
  const allowed = new Set([CAREERS_URL])
  const reads = []
  const transport = createBoundedPublicCareerTransport({ ...options, source: SOURCE, timeoutMs: options.sourceTimeoutMs ?? 90_000,
    allowedURL: (url, method) => allowed.has(url) && method === 'GET', fetchImpl: async (url, init) => {
      const response = await request(url, { ...init, cache: 'no-store' })
      if (response.status === 202 || response.status === 423 || response.headers.get('x-vercel-mitigated') === 'challenge'
        || ACCESS_LOCATION.test(response.headers.get('location') ?? '')) {
        const error = buildHttpError(response, url)
        await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
        throw Object.assign(error, { abortRetries: true, softFailure: true, upstreamOutage: true,
          failureKind: 'blocked_or_access_denied', lifecycleCleanupAllowed: false })
      }
      return response
    } })
  const read = async (url, kind = 'html') => {
    const body = await (kind === 'json' ? transport.fetchJson(url) : transport.fetchText(url))
    reads.push(url)
    return body
  }
  try {
    const publisher = publisherRoster(await read(CAREERS_URL))
    const binder = [...publisher.values()].find(role => role.worksite.includes(';')) ?? publisher.values().next().value
    for (const role of publisher.values()) allowed.add(role.url)
    verifyRole(await read(binder.url), binder)
    allowed.add(FEED_URL)
    const payload = await read(FEED_URL, 'json')
    const roles = matchNative(payload, publisher)
    for (const role of roles.values()) if (role.requiresDetail && role.id !== binder.id) verifyRole(await read(role.url), role)
    const closingPublisher = publisherRoster(await read(CAREERS_URL))
    const closingPayload = await read(FEED_URL, 'json')
    need(isDeepStrictEqual(roles, matchNative(closingPayload, closingPublisher)) && isDeepStrictEqual(payload, closingPayload),
      'Current Collibra publisher or Greenhouse inventory changed during collection')

    const india = [...roles.values()].filter(role => role.countries.includes('India'))
    const normalized = india.length ? await createPublishingGapAtsScraper({ source: SOURCE, companyName: BRAND, atsPlatform: 'greenhouse',
      boardToken: SOURCE, companyCareerPage: CAREERS_URL, sourceScopeComplete: false }).run({
      signal: transport.signal, fetchJson: async () => payload,
    }) : []
    need(normalized.length === india.length && normalized.every(job => roles.get(String(job.jobId))?.countries.includes('India')),
      'Current Collibra India roles could not be safely mapped to their verified postings')
    const jobs = normalized.map(job => {
      const role = roles.get(String(job.jobId))
      return { ...job, sourceUrl: role.url, applyUrl: role.url, link: role.url, lifecycleCleanupAllowed: false }
    })
    const observation = { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: roles.size, observedVacancyCount: roles.size,
      sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null }
    attachSourceObservationEvidence(jobs, observation)
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: { ...observation, lifecycleCleanupAllowed: false,
      configuredIndiaPostings: india.length, nativeInternalRequisitions: new Set([...roles.values()].map(role => role.nativeInternalJobId)).size,
      openingClosingMatched: true, worksiteProofs: [...roles.values()], nativeRecords: payload.jobs, publicRequests: reads,
    } })
    transport.signal.throwIfAborted()
    const verifiedAt = typeof options.now === 'function' ? options.now() : options.now ?? new Date().toISOString()
    return attachInventoryEvidence(jobs, { status: 'complete-inventory', surface: CAREERS_URL, firstParty: true, listingComplete: true,
      reportedTotal: roles.size, indiaFacetCount: india.length, pagesFetched: reads.length, lifecycleCleanupAllowed: false, verifiedAt,
      reason: 'Complete current Collibra posting IDs and worksites match the employer roster and its declared native board.' })
  } finally {
    transport.close()
  }
}
