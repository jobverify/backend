import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence, normalizeInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readLiteralFlightRecords } from '../../scraper-support/utils/kulaFlight.js'
import { readHubSpotDetailRecords } from './roleFlight.js'

export const PUBLIC_CAREERS_URL = 'https://careers.hubspot.com/en/jobs/'
const PUBLISHER = 'Grow better with HubSpot. | HubSpot Careers'
const RENDERER = 'https://careers.hubspot.com/_next/static/immutable/chunks/1ctfxxbc4fxj0.js'
const RENDERER_SHA256 = '3e8ad061f6f58f1c919774ff96226866da1ff781dec51efa16f46baf8bf8925b'
const MODULE = 293515
const MAX_PAGES = 12
const MAX_GEOGRAPHY_DETAILS = 12
const ACCESS = new Set([401, 402, 403, 406, 407, 429, 451, 999])
const digest = value => createHash('sha256').update(value).digest('hex')
const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''

function need(condition, message) {
  if (!condition) throw Error(`HubSpot public inventory: ${message}`)
}

function resolve(value, records, seen = new Set()) {
  if (value === '$undefined') return undefined
  if (typeof value !== 'string' || !/^\$[a-f0-9]+$/i.test(value)) return value
  const id = value.slice(1)
  const record = records.get(id)
  need(record && !seen.has(id) && seen.size < 24 && ['text', 'model'].includes(record.kind), 'unknown or cyclic literal value')
  return record.kind === 'text' ? record.value : resolve(record.value, records, new Set([...seen, id]))
}

function findJobResults(records) {
  const matches = []
  const walk = (value, depth = 0) => {
    if (!value || typeof value !== 'object') return
    need(depth < 80, 'unexpected job model nesting')
    if (Array.isArray(value) && value[0] === '$' && /^\$L[0-9a-f]+$/i.test(value[1] ?? '')) {
      const module = records.get(value[1].slice(2))
      if (module?.raw.startsWith('I[')) {
        const [moduleId, dependencies, component] = JSON.parse(module.raw.slice(1))
        if (component === 'JobResults') {
          need(moduleId === MODULE && Array.isArray(dependencies) && value.length === 4, 'reviewed JobResults component changed')
          const assets = dependencies.map(reference => resolve(reference, records))
          need(assets.some(path => typeof path === 'string' && new URL(path, PUBLIC_CAREERS_URL).href === RENDERER), 'public renderer declaration changed')
          matches.push(value[3])
        }
      }
    }
    for (const child of Object.values(value)) walk(child, depth + 1)
  }
  for (const record of records.values()) if (record.kind === 'model') walk(record.value)
  need(matches.length === 1 && matches[0] && typeof matches[0] === 'object', 'unique active JobResults model unavailable')
  return matches[0]
}

const regionLabels = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' })
const countryCodes = new Map()
for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
  const code = String.fromCharCode(a, b)
  const label = regionLabels.of(code)
  if (label && !['ZZ','XA','XB','UN','EU','EZ','QO'].includes(code)) countryCodes.set(label.toLowerCase(), code)
}
countryCodes.set('usa', 'US')
countryCodes.set('u.s.a.', 'US')
countryCodes.set('uk', 'GB')

function publishedLocations(location, cities) {
  const parts = location.split(/\s*(?:\||;|\n)\s*/).filter(Boolean)
  const result = parts.map(part => {
    const site = part.replace(/^(?:Flex|Remote|Office|On[- ]Site|Hybrid)\s*-\s*/i, '').trim()
    const fields = site.split(',').map(field => field.trim().toLowerCase())
    const explicit = countryCodes.get(fields.at(-1))
    const mentioned = new Set(fields.map(field => countryCodes.get(field)).filter(Boolean))
    if (explicit) return mentioned.size === 1 ? explicit : null
    const matches = cities.filter(({ label }) => site.toLowerCase() === label || part.toLowerCase() === label)
    const countries = [...new Set(matches.map(row => row.countryCode))]
    return countries.length === 1 ? countries[0] : null
  })
  return result.length > 0 && result.every(Boolean) ? [...new Set(result)] : []
}

const reviewedUsAddresses = new Set(['San Francisco, California','Cambridge, Massachusetts'])

export function qualifyHubSpotRoleCountry(html, row) {
  const document = readNativeDocument(html)
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  need(canonical.length === 1 && canonical[0].attrs.href === row.url,
    'individual role canonical changed')
  const titles = activeHead(html).titles
  need(titles.length === 1 && clean(titles[0]).replace(/\s+,/g, ',') === `${row.title}, ${row.location} | HubSpot Careers`, 'role title or location heading disagrees')
  const records = readHubSpotDetailRecords(html)
  const model = []
  const walk = (value, recordId, depth = 0) => {
    if (!value || typeof value !== 'object') return
    need(depth < 80, 'unexpected individual role nesting')
    if (!Array.isArray(value) && value.jobId === row.id && value.jobData) {
      model.push({ recordId, job: resolve(value.jobData, records) })
    }
    for (const child of Object.values(value)) walk(child, recordId, depth + 1)
  }
  for (const [recordId, frame] of records) if (frame.kind === 'model') walk(frame.value, recordId)
  need(model.length === 1, 'individual authored role model missing or ambiguous')
  const { recordId, job } = model[0]
  need(String(job?.id) === row.id && clean(resolve(job.title, records)) === row.title, 'role data ID or title disagrees')
  const locations = resolve(job.locations, records)
  need(Array.isArray(locations) && locations.length === 1, 'individual role does not specify one exact worksite')
  const location = resolve(locations[0], records)
  need(location && typeof location === 'object' && clean(resolve(location.city, records)) === row.location
    && clean(resolve(location.identifier, records)) === row.location, 'individual role location disagrees')
  const nativeCountry = resolve(location.country, records)
  const nativeCountryCode = resolve(location.countryCode, records)
  const recognized = countryCodes.get(clean(nativeCountry).toLowerCase())
  const code = clean(nativeCountryCode).toUpperCase()
  need((!nativeCountry || recognized) && (!code || /^[A-Z]{2}$/.test(code) && regionLabels.of(code))
    && (!recognized || !code || recognized === code), 'individual role supplies conflicting country evidence')
  const cityState = row.location.replace(/^Flex\s*-\s*/i, '')
  const reviewedAddress = reviewedUsAddresses.has(cityState)
  const country = code || recognized || (reviewedAddress ? 'US' : null)
  need(country && (!reviewedAddress || country === 'US'), 'individual role country remains unresolved')
  return { id: row.id, url: row.url, location: row.location, country, nativeCountry: nativeCountry ?? null,
    nativeCountryCode: nativeCountryCode ?? null, frame: recordId, evidence: code || recognized ? 'published-role-country' : 'published-role-city-and-state' }
}

export function parseHubSpotPage(html, expectedPage) {
  const document = readNativeDocument(html)
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  need(canonical.length === 1 && canonical[0].attrs.href === PUBLIC_CAREERS_URL
    && JSON.stringify(activeHead(html).titles) === JSON.stringify([PUBLISHER]), 'exact careers canonical or publisher title changed')
  const active = document.nodes(node => node.tag === 'script' && !node.attrs.src
    && /^(?:|module|(?:text|application)\/javascript)$/i.test(node.attrs.type ?? '') && !Object.hasOwn(node.attrs, 'nomodule'))
  const records = readLiteralFlightRecords(active.map(node => `<script>${node.raw ?? ''}</script>`).join(''), { allowEmptyAsyncStreams: true })
  need(records?.size > 0, 'public literal jobs model unavailable')
  const props = findJobResults(records)
  const { currentPage, totalPages, totalJobs, pageSize, locale } = props
  need(locale === 'en' && currentPage === expectedPage && Number.isSafeInteger(totalJobs) && totalJobs >= 0
    && Number.isSafeInteger(pageSize) && pageSize > 0 && pageSize <= 50 && Number.isSafeInteger(totalPages)
    && totalPages === Math.max(1, Math.ceil(totalJobs / pageSize)) && totalPages <= MAX_PAGES && currentPage <= totalPages,
  'page controls or count changed')

  const filterMetadata = resolve(props.filterMetadata, records)
  const mappings = resolve(filterMetadata?.mappings, records)
  const cityMapping = resolve(mappings?.countryToCity, records)
  need(cityMapping && typeof cityMapping === 'object' && !Array.isArray(cityMapping), 'country and city declarations unavailable')
  const cities = Object.entries(cityMapping).flatMap(([country, value]) => {
    const countryCode = countryCodes.get(country.toLowerCase())
    const group = resolve(value, records)
    need(countryCode && Array.isArray(group), 'country mapping shape changed')
    return group.flatMap(item => {
      const entry = resolve(item, records)
      const label = clean(typeof entry === 'string' ? entry : entry?.label ?? entry?.value ?? entry?.name).toLowerCase()
      return label ? [{ countryCode, label }] : []
    })
  })
  const jobs = resolve(props.jobs, records)
  const expectedRows = Math.min(pageSize, Math.max(0, totalJobs - (currentPage - 1) * pageSize))
  need(Array.isArray(jobs) && jobs.length === expectedRows, 'public page membership does not match its declared count')
  const rows = jobs.map(item => {
    const row = resolve(item, records)
    const id = resolve(row.id, records), title = clean(resolve(row.title, records)), location = clean(resolve(row.locations, records))
    const href = new URL(resolve(row.url, records), PUBLIC_CAREERS_URL)
    need(typeof id === 'string' && /^\d{4,12}$/.test(id) && title && href.origin === new URL(PUBLIC_CAREERS_URL).origin
      && href.pathname.startsWith(`/en/jobs/${id}/`) && /^\/en\/jobs\/\d+\/(?:[a-z0-9-]|%[a-f0-9]{2})+\/$/i.test(href.pathname)
      && !href.search && !href.hash && !href.username && !href.password, 'role identity, title or declared route changed')
    return { id, title, location, countries: publishedLocations(location, cities), url: href.href,
      displayDate: clean(resolve(row.displayDate, records)), workPattern: clean(resolve(row.workPattern, records)) }
  })
  need(new Set(rows.map(row => row.id)).size === rows.length, 'duplicate native job IDs')
  return { currentPage, totalPages, totalJobs, pageSize, rows, declaredCountries: Object.keys(cityMapping), cities }
}

const pageUrl = page => page === 1 ? PUBLIC_CAREERS_URL : `${PUBLIC_CAREERS_URL}?page=${page}`

export async function runHubSpotPublication({ fetchImpl = globalThis.fetch, signal, now = () => new Date(), onAudit } = {}) {
  const clock = new Date(typeof now === 'function' ? now() : now)
  need(Number.isFinite(clock.valueOf()), 'invalid report clock')
  signal?.throwIfAborted()
  const limit = AbortSignal.timeout(85000)
  const combined = signal ? AbortSignal.any([signal, limit]) : limit
  const responses = [], openingPages = [], closingPages = [], roleGeography = [], detailHolds = []
  const audit = { responses, openingPages, closingPages, roleGeography, detailHolds,
    lifecycleCleanupAllowed: false, companyGlobalTotal: null, companyIndiaTotal: null }
  const fallback = () => normalizeInventoryEvidence({ status: 'coverage-gap', surface: PUBLIC_CAREERS_URL, firstParty: openingPages.length > 0,
    listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: openingPages.length + closingPages.length,
    reportedTotal: null, indiaFacetCount: null, verifiedAt: clock,
    reason: 'The configured public roles, their exact geography, or a required publisher read remains unqualified.' })
  const gap = (reason, details = {}) => Object.assign(Error(`HubSpot public inventory: ${reason}`), {
    softFailure: true, abortRetries: true, failureKind: 'coverage_gap', lifecycleCleanupAllowed: false,
    sourceScopeComplete: false, inventoryEvidence: fallback(), ...details,
  })
  const read = async (url, type) => {
    const script = type === 'script'
    const entry = { url, status: null, bodyComplete: false }
    responses.push(entry)
    const response = await boundedDeclaredPublicGet(url, { signal: combined, timeoutMs: 14000,
      overflowError: gap('publisher response exceeded its byte limit'), fetchImpl: async (input, init) => {
        const native = await fetchImpl(input, { ...init, credentials: 'omit', headers: {
          ...init.headers, Accept: script ? 'application/javascript,text/javascript' : 'text/html,application/xhtml+xml',
        } })
        const location = native.headers.get('location')
        const accountRedirect = location && URL.canParse(location, url)
          && /^\/(?:authwall|sign-in|login|checkpoint)(?:\/|$)/i.test(new URL(location, url).pathname)
        const challenge = isHttpAccessChallenge(native)
        const terminal = challenge || ACCESS.has(native.status) || Boolean(accountRedirect)
        Object.assign(entry, { status: native.status, finalUrl: native.url, location, retryAfter: native.headers.get('retry-after'), challenge, terminal })
        if (terminal || native.status !== 200 || native.url !== url) {
          void disposeResponseBody(native, { bestEffort: true }).catch(() => {})
          if (terminal) throw gap(`HTTP ${native.status} held at the exact publisher`, { failureKind: 'blocked_or_access_denied',
            upstreamOutage: true, status: native.status, requestUrl: url, accessChallenge: challenge })
          throw gap(`publisher HTTP ${native.status} or response identity drift`, { status: native.status, requestUrl: url })
        }
        return native
      },
    })
    const bytes = Buffer.from(response.bodyBase64, 'base64')
    const entity = new TextDecoder('utf8', { fatal: true }).decode(bytes)
    const mime = response.headers['content-type'] ?? ''
    if (!script && (activeHead(entity).titles.some(title => /^(?:just a moment|request blocked|access denied|attention required|sign in|verify (?:that )?you are human)/i.test(title))
        || /\b(?:_cf_chl_opt|challenge-running|challenge-form)\b/i.test(entity.slice(0, 18000)))) {
      Object.assign(entry, { challenge: true, terminal: true })
      throw gap('HTTP 200 access challenge at the exact publisher', { failureKind: 'blocked_or_access_denied', upstreamOutage: true,
        status: 200, requestUrl: url, accessChallenge: true })
    }
    need(script ? /^(?:application|text)\/(?:x-)?javascript\b/i.test(mime) : /^text\/html\b/i.test(mime), 'unexpected publisher MIME')
    Object.assign(entry, { mime, bytes: bytes.length, sha256: digest(bytes), bodyComplete: true })
    return entity
  }

  try {
    const first = parseHubSpotPage(await read(PUBLIC_CAREERS_URL), 1)
    openingPages.push(first)
    need(digest(await read(RENDERER, 'script')) === RENDERER_SHA256, 'reviewed pagination renderer changed')
    for (let page = 2; page <= first.totalPages; page++) openingPages.push(parseHubSpotPage(await read(pageUrl(page)), page))
    const consistentCounts = openingPages.every(page => page.totalPages === first.totalPages && page.totalJobs === first.totalJobs && page.pageSize === first.pageSize)
    const rows = openingPages.flatMap(page => page.rows)
    need(consistentCounts && rows.length === first.totalJobs && new Set(rows.map(row => row.id)).size === rows.length, 'opening roster membership did not reconcile')
    Object.assign(audit, { openingReportedTotal: first.totalJobs, openingObservedRoles: rows.length })
    for (const row of rows.filter(row => row.countries.length === 0).slice(0, MAX_GEOGRAPHY_DETAILS)) {
      let detail
      try {
        detail = await read(row.url)
      } catch (error) {
        combined.throwIfAborted()
        detailHolds.push({ id: row.id, url: row.url, reason: error.message })
        if (![404, 410].includes(error.status) || responses.at(-1).terminal) throw error
        continue
      }
      try {
        roleGeography.push(qualifyHubSpotRoleCountry(detail, row))
      } catch (error) {
        detailHolds.push({ id: row.id, url: row.url, reason: error.message })
      }
    }
    for (let page = 1; page <= first.totalPages; page++) closingPages.push(parseHubSpotPage(await read(pageUrl(page)), page))
    need(JSON.stringify(openingPages) === JSON.stringify(closingPages), 'opening and closing configured roster did not reconcile')
    const byId = new Map(roleGeography.map(row => [row.id, row.country]))
    const qualified = rows.map(row => row.countries.length || !byId.has(row.id) ? row : { ...row, countries: [byId.get(row.id)] })
    const unknown = qualified.filter(row => row.countries.length === 0)
    const india = qualified.filter(row => row.countries.includes('IN'))
    Object.assign(audit, { nativeReportedTotal: first.totalJobs, matchedNativeRoles: rows.length,
      verifiedWorksiteCountries: [...new Set(qualified.flatMap(row => row.countries))].sort(), countryHolds: unknown, indiaRolesRequiringDetails: india,
      configuredIndiaTotal: unknown.length === 0 ? india.length : null, publisherRosterComplete: true })
    const evidence = unknown.length || india.length ? fallback() : normalizeInventoryEvidence({ status: 'verified-empty', surface: PUBLIC_CAREERS_URL,
      firstParty: true, listingComplete: true, lifecycleCleanupAllowed: false, pagesFetched: openingPages.length + closingPages.length,
      reportedTotal: 0, indiaFacetCount: 0, verifiedAt: clock,
      reason: 'Both runs of the configured first-party roster match. All listed roles have published non-India worksites.' })
    const jobs = attachInventoryEvidence([], evidence)
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit })
    return jobs
  } catch (error) {
    signal?.throwIfAborted()
    if (error?.inventoryEvidence) throw Object.assign(error, { nativeCollectionEvidence: audit })
    const code = error?.cause?.code ?? error?.code
    const network = error.name === 'TimeoutError' || typeof code === 'string' && /^(?:ERR_TLS|ERR_SSL|CERT_|UND_ERR_|ECONN|ENOTFOUND|UNABLE_TO_VERIFY_)/.test(code)
    throw gap(error.message, { cause: error, nativeCollectionEvidence: audit, ...(network ? { failureKind: 'network_or_timeout' } : {}) })
  } finally {
    if (typeof onAudit === 'function') await onAudit(audit)
  }
}
