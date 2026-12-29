import { isDeepStrictEqual } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { createPublicIO } from '../../scraper-support/native-sources/publicIO.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { greenhouseLocationLabels, hasUnhandledGreenhouseGeography } from '../../scraper-support/utils/greenhouseLocations.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createPublishingGapAtsScraper, publicAtsInventoryError } from '../../scraper-support/utils/publishingGapAts.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

export const CAREERS_URL = 'https://www.fieldwire.com/jobs/'
export const BOARD_URL = 'https://boards-api.greenhouse.io/v1/boards/fieldwire/jobs?content=true'
const DECLARATION = 'https://boards.greenhouse.io/embed/job_board/js?for=fieldwire'
const SOURCE = 'fieldwire'
const ACCESS_STATUS = new Set([401, 403, 406, 407, 423, 429, 451])
const LOGIN_ROUTE = /\/(?:authwall|checkpoint|login|sign-in|signin|sso)(?:[/?#]|$)/i
const HTML = /^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i
const JSON_TYPE = /^application\/json(?:;|$)/i
const titleSuffix = ' | Fieldwire by Hilti'
const normalize = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const fail = (message, detail = {}) => firstPartyFailure(SOURCE, message, { failureKind: 'coverage_gap', ...detail })
const need = (condition, message) => { if (!condition) throw fail(message) }

function roleId(href, base) {
  if (typeof href !== 'string' || !URL.canParse(href, base)) return null
  const url = new URL(href, base)
  const id = /^(?:\/job\/)([1-9][0-9]{0,14})\/?$/.exec(url.pathname)?.[1]
  return id && url.origin === new URL(CAREERS_URL).origin && !url.username && !url.password
    && !url.hash && url.search === `?gh_jid=${id}` ? id : null
}

function verifyPage(html, title, canonical) {
  const document = readNativeDocument(html)
  const titles = activeHead(html).titles
  const links = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  need(titles.length === 1 && titles[0] === title && links.length === 1 && links[0].attrs.href === canonical
    && !document.nodes(node => node.tag === 'base').length, 'The current Fieldwire publisher identity changed')
  return document
}

function employerRoster(html) {
  const document = verifyPage(html, `Careers${titleSuffix}`, CAREERS_URL)
  const lists = document.nodes(node => node.tag === 'div' && document.hasClass(node, 'jobs'))
  const headings = document.nodes(node => /^h[1-6]$/.test(node.tag) && document.text(node) === 'Current openings')
  need(lists.length === 1 && headings.length === 1, 'The current Fieldwire openings section changed')
  const cards = document.nodes(node => node.tag === 'div' && document.hasClass(node, 'job'), lists[0])
  need(cards.length > 0 && cards.length <= 80, 'The current Fieldwire role roster is empty or exceeds the supported bound')
  const roles = new Map()
  for (const card of cards) {
    const links = document.nodes(node => node.tag === 'a' && document.hasClass(node, 'job-title'), card)
    const locations = document.nodes(node => document.hasClass(node, 'job-location'), card)
    const id = roleId(links[0]?.attrs.href, CAREERS_URL)
    need(id && links.length === 1 && locations.length === 1 && !roles.has(id), 'The Fieldwire role card identity changed')
    const title = document.text(links[0]), worksite = document.text(locations[0])
    need(title && worksite, 'The Fieldwire role card lost its title or authored worksite')
    roles.set(id, { id, title, worksite, url: new URL(links[0].attrs.href, CAREERS_URL).href })
  }
  return roles
}

function verifyRole(html, role) {
  const canonical = new URL(`/job/${role.id}/`, CAREERS_URL).href
  const document = verifyPage(html, `${role.title} Job Available, ${role.worksite}${titleSuffix}`, canonical)
  const details = document.nodes(node => document.hasClass(node, 'job-page'))
  const preloads = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'preload' && node.attrs.as === 'script'
    && node.attrs.href === DECLARATION)
  need(details.length === 1 && preloads.length === 1, 'The Fieldwire role lost its declared Greenhouse board identity')
  const titles = document.nodes(node => node.tag === 'h1' && document.hasClass(node, 'job-title'), details[0])
  const locations = document.nodes(node => document.hasClass(node, 'location'), details[0])
  const forms = document.nodes(node => node.attrs.id === 'grnhse_app', details[0])
  const applications = document.nodes(node => node.tag === 'a' && node.attrs.href === '#grnhse_app'
    && document.text(node) === 'APPLY NOW', details[0])
  need(titles.length === 1 && document.text(titles[0]) === role.title && locations.length === 1
    && document.text(locations[0]) === role.worksite && forms.length === 1 && applications.length === 1,
  'The current Fieldwire role title, worksite or public application declaration changed')
}

const officeCountries = new Map([
  ['United States', 'United States'], ['United States - HFI', 'United States'], ['United States - HNA', 'United States'],
  ['Great Britain', 'United Kingdom'],
  ['Netherlands', 'Netherlands'], ['Austria', 'Austria'], ['Denmark', 'Denmark'], ['Australia', 'Australia'], ['India', 'India'],
])
const worksitePatterns = [
  ['United States', /^(?:United States|Remote \(United States\)|San Francisco, CA)$/i],
  ['United Kingdom', /^Manchester, England$/i], ['Belgium', /^Antwerp, Belgium$/i],
  ['Netherlands', /^Randstad, Netherlands$/i], ['Austria', /^(?:Vienna, )?Austria$/i], ['Denmark', /^Copenhagen, Denmark$/i],
  ['Australia', /^Australia$/i],
  ['India', /^(?:(?:Bengaluru|Bangalore|Hyderabad|Pune|Gurugram|Gurgaon|Mumbai|Chennai|Noida|Delhi|Ahmedabad)(?:, India)?|India)$/i],
]

function reconcile(payload, employer) {
  need(!publicAtsInventoryError(payload) && !publicAtsInventoryError(payload?.meta) && Array.isArray(payload?.jobs)
    && payload.meta?.total === payload.jobs.length && payload.jobs.length === employer.size
    && payload.hasMore !== true && payload.meta.hasMore !== true && !payload.next && !payload.meta.next,
  'The Fieldwire publisher and current Greenhouse inventory counts differ')
  const roles = new Map()
  for (const native of payload.jobs) {
    const id = roleId(native?.absolute_url, CAREERS_URL)
    const role = employer.get(id)
    need(role && Number.isSafeInteger(native.id) && String(native.id) === id && !roles.has(id)
      && Number.isSafeInteger(native.internal_job_id) && native.internal_job_id > 0 && native.company_name === 'Fieldwire'
      && native.isListed !== false && normalize(native.title) === role.title && normalize(native.location?.name) === role.worksite,
    'The current Fieldwire role identity, title or worksite differs between publisher and board')
    const countries = role.worksite.split(/\s+or\s+/i).map(location => worksitePatterns.find(([, known]) =>
      known.test(location.replace(/\s+\((?:Remote|Hybrid|On[- ]site)\)$/i, '')))?.[0])
    const assigned = Array.isArray(native.offices) && native.offices.length === 1 ? native.offices[0] : null
    const office = assigned?.name, country = countries[0]
    const alternateOffice = (country === 'Australia' && office === 'A2') || (country === 'Belgium' && office === 'Netherlands')
    need(country && countries.every(value => value === country) && assigned?.location == null
      && (officeCountries.get(office) === country || alternateOffice) && !hasUnhandledGreenhouseGeography(native)
      && greenhouseLocationLabels(native).every(location => [role.worksite, office, country].includes(location)),
    `A current Fieldwire posting has an unresolved native worksite or office (${id})`)
    roles.set(id, { ...role, country, nativeOffice: office,
      requiresDetail: alternateOffice || countries.length > 1 || country === 'India' })
  }
  return roles
}

async function collect(provider, options) {
  const { fetchImpl = globalThis.fetch, fetchPage } = options
  const sourceTimeout = AbortSignal.timeout(options.sourceTimeoutMs ?? 90_000)
  const signal = options.signal ? AbortSignal.any([options.signal, sourceTimeout]) : sourceTimeout
  const allowed = new Set([CAREERS_URL])
  let requestStarted = 0, transportError
  const request = async (url, init) => {
    const response = await fetchImpl(url, { ...init, credentials: 'omit', cache: 'no-store' })
    if (ACCESS_STATUS.has(response.status) || isHttpAccessChallenge(response)
      || response.headers.get('x-vercel-mitigated') === 'challenge' || LOGIN_ROUTE.test(response.headers.get('location') ?? '')) {
      const error = buildHttpError(response, url)
      await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
      throw Object.assign(error, { abortRetries: true, failureKind: 'blocked_or_access_denied', lifecycleCleanupAllowed: false,
        softFailure: true, upstreamOutage: true })
    }
    return response
  }
  const loadOriginal = async (url, init) => {
    try {
      if (fetchPage && !options.fetchImpl) return await fetchPage(url, { ...init, redirect: 'manual', credentials: 'omit' })
      const wait = requestStarted + 500 - Date.now()
      if (wait > 0) await delay(wait, undefined, { signal })
      requestStarted = Date.now()
      return await boundedDeclaredPublicGet(url, { fetchImpl: request, signal, timeoutMs: options.requestTimeoutMs ?? 15_000,
        overflowError: fail('The Fieldwire public response exceeded its byte budget') })
    } catch (error) {
      transportError = error
      throw error
    }
  }
  const io = createPublicIO({ fetchPage: loadOriginal, signal, allowed: url => allowed.has(url.href) })
  const read = async (url, type) => {
    const page = await io.load(url, { fresh: true })
    if (transportError) throw transportError
    const { status, finalURL, headers } = page ?? {}
    const boundary = ACCESS_STATUS.has(status) || isHttpAccessChallenge({ headers: new Headers(headers) })
      || headers?.['x-vercel-mitigated'] === 'challenge' || LOGIN_ROUTE.test(headers?.location ?? '')
    if (boundary || status !== 200 || finalURL !== url) throw fail('The exact current Fieldwire public response is unavailable', {
      status, httpStatus: status, requestedUrl: url, responseUrl: finalURL, retryAfter: headers?.['retry-after'] ?? null,
      failureKind: boundary ? 'blocked_or_access_denied' : status >= 500 ? 'network_or_timeout' : 'surface_drift_or_fail_closed',
    })
    need(page.usable && page.bytes > 0 && type.test(headers['content-type'] ?? ''), 'Original Fieldwire public entity or MIME is unavailable')
    return page
  }

  const opening = employerRoster((await read(CAREERS_URL, HTML)).originalText)
  const binder = [...opening.values()].find(role => /\s+or\s+/i.test(role.worksite)) ?? opening.values().next().value
  for (const role of opening.values()) allowed.add(role.url)
  verifyRole((await read(binder.url, HTML)).originalText, binder)
  allowed.add(BOARD_URL)
  const payload = io.json(await read(BOARD_URL, JSON_TYPE))
  const roles = reconcile(payload, opening)
  for (const role of roles.values()) {
    if (role.requiresDetail && role.id !== binder.id) verifyRole((await read(role.url, HTML)).originalText, role)
  }
  const closing = employerRoster((await read(CAREERS_URL, HTML)).originalText)
  const closingPayload = io.json(await read(BOARD_URL, JSON_TYPE))
  const closingRoles = reconcile(closingPayload, closing)
  need(isDeepStrictEqual(roles, closingRoles) && isDeepStrictEqual(payload, closingPayload),
    'The exact Fieldwire publisher or Greenhouse data changed during collection')

  const india = [...roles.values()].filter(role => role.country === 'India')
  const jobs = india.length ? await createPublishingGapAtsScraper(provider).run({ fetchJson: async () => payload, signal }) : []
  need(jobs.length === india.length && jobs.every(job => roles.get(String(job.jobId))?.country === 'India'),
    'The verified Fieldwire India roles could not be safely normalized')
  signal.throwIfAborted()
  const verifiedAt = typeof options.now === 'function' ? options.now() : options.now ?? new Date().toISOString()
  const observation = { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: roles.size,
    observedVacancyCount: roles.size, companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false }
  attachSourceObservationEvidence(jobs, observation)
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    ...observation, lifecycleCleanupAllowed: false, configuredIndiaVacancies: india.length, openingClosingMatched: true,
    worksiteProofs: [...roles.values()], nativeRecords: payload.jobs,
    publicRequestReceipts: io.rawPages.map(({ url, status, finalURL, bytes, bodySHA256 }) => ({ url, status, finalURL, bytes, bodySHA256 })),
  } })
  return attachInventoryEvidence(jobs, { status: 'complete-inventory', firstParty: true, listingComplete: true,
    surface: CAREERS_URL, pagesFetched: io.rawPages.length, reportedTotal: roles.size, indiaFacetCount: india.length,
    lifecycleCleanupAllowed: false, verifiedAt,
    reason: 'Complete current Fieldwire roster and worksites matched between its public careers page and its declared Greenhouse board.' })
}

export function runFieldwire(provider, options) {
  if (options.fetchJson && !options.fetchPage && !options.fetchImpl) {
    return createPublishingGapAtsScraper({ ...provider, sourceScopeComplete: false }).run(options)
  }
  return collect(provider, options)
}
