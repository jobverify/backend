import { isDeepStrictEqual } from 'node:util'

import { boundedDeclaredPublicRead } from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import { nativeCountryName, oneNative, plainNativeHTML } from '../../scraper-support/shared/nativeJobPosting.js'
import { document } from '../../scraper-support/shared/rmkNativePairHtml.js'
import { activeHead } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { sourcePublicationDateFields } from '../../src/utils/jobPublicationDate.js'
import { hasSourceDescription } from '../../src/utils/jobSourceContent.js'

export const CAREERS_URL = 'https://www.klook.com/careers/'
export const PUBLIC_BOARD = 'https://hire-r1.mokahr.com/social-recruitment/klookcareers/100000176'
const ATS_ORIGIN = new URL(PUBLIC_BOARD).origin
const LISTING = ATS_ORIGIN + '/api/outer/ats-apply/website/jobs/v2'
const WORKSITES = ATS_ORIGIN + '/api/outer/ats-apply/website/group-by-job'
const ROLE = ATS_ORIGIN + '/api/outer/ats-apply/website/job'
const ORG = 'klookcareers', SITE = 100000176, LOCALE = 'en-US'
const PAGE_SIZE = 30, MAX_POSTINGS = 1500
const sessionCookies = new Set(['csrfCk', 'locale', 'moka-apply', 'connect.sid', 'sl-session', `WEBSITE_${ORG}_${SITE}`])
const recordsById = (a, b) => String(a.id).localeCompare(String(b.id))
const countryOf = label => label === 'USA' ? 'United States' : nativeCountryName(label)
const failure = message => Object.assign(new Error('Klook public inventory: ' + message), {
  code: 'KLOOK_PUBLIC_INVENTORY_INCOMPLETE', softFailure: true, abortRetries: true,
  failureKind: 'coverage_gap', lifecycleCleanupAllowed: false,
})
const ensure = (condition, message) => { if (!condition) throw failure(message) }

function createPublicSession({ fetchImpl, signal }) {
  const cookies = new Map()
  let reads = 0

  async function read(url, payload) {
    const native = url !== CAREERS_URL
    const request = payload === undefined ? { method: 'GET' } : { method: 'POST', body: JSON.stringify(payload) }
    const packet = await boundedDeclaredPublicRead(url, {
      signal, request, overflowError: failure('the public response exceeded the permitted body size'),
      async fetchImpl(url, init) {
        const headers = { Accept: payload === undefined ? 'text/html' : 'application/json' }
        if (native) {
          headers['Accept-Language'] = LOCALE
          if (cookies.size) headers.Cookie = [...cookies.values()].join('; ')
        }
        if (payload !== undefined) Object.assign(headers, {
          'Content-Type': 'application/json', Origin: ATS_ORIGIN, Referer: PUBLIC_BOARD,
        })
        const response = await fetchImpl(url, { ...init, headers, credentials: 'omit', cache: 'no-store' })
        if (native && response.url === url && [200, 302].includes(response.status)) {
          for (const cookie of response.headers.getSetCookie()) {
            const item = cookie.split(';', 1)[0], name = item.slice(0, item.indexOf('='))
            if (!sessionCookies.has(name)) continue
            if (item === name + '=' || /;\s*Max-Age=0(?:;|$)/i.test(cookie)) cookies.delete(name)
            else cookies.set(name, item)
          }
        }
        return response
      },
    })
    reads++
    ensure(packet.url === url, 'the public response changed origin or route')
    const type = packet.headers['content-type']?.split(';', 1)[0]?.trim().toLowerCase()
    if (payload !== undefined) {
      ensure(packet.status === 200 && type === 'application/json', 'the declared public results API is unavailable')
      const envelope = JSON.parse(Buffer.from(packet.bodyBase64, 'base64').toString('utf8'))
      ensure(envelope.code === 0 && envelope.success === true && envelope.data && typeof envelope.data === 'object',
        'the public results envelope is incomplete')
      return envelope.data
    }
    const isBootstrap = url === PUBLIC_BOARD && packet.status === 302 && packet.headers.location === new URL(PUBLIC_BOARD).pathname
    if (isBootstrap) return null
    ensure(packet.status === 200 && type === 'text/html', 'the published careers page is unavailable')
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(packet.bodyBase64, 'base64'))
  }

  return { read, pagesFetched: () => reads }
}

function verifyOfficialLink(html) {
  const doc = document(html)
  ensure(activeHead(html).titles.includes('Klook Travel') && doc.nodes(n => n.tag === 'a' && URL.canParse(n.attrs.href, CAREERS_URL))
    .some(node => {
      const href = new URL(node.attrs.href, CAREERS_URL)
      href.hash = ''
      return href.href === PUBLIC_BOARD
    }), 'the company careers page no longer declares the Klook public board')
}

function verifyAnonymousBoard(html) {
  const doc = document(html)
  ensure(activeHead(html).titles.includes('Klook Careers'), 'the native careers board identity changed')
  const initial = oneNative(doc.nodes(n => n.tag === 'input' && n.attrs.id === 'init-data'), 'native Klook site declaration')
  const model = JSON.parse(initial.attrs.value)
  ensure(model.org?.id === ORG && model.org.name === 'Klook' && model.org.siteId === SITE
    && String(model.siteId) === String(SITE) && model.mode === 'social' && model.isAdmin === false,
  'the native public tenant or site selection changed')
}

function readWorksites(raw) {
  ensure(Array.isArray(raw) && raw.length > 0, 'a public posting has no worksites')
  const ids = new Set()
  return raw.map(location => {
    const country = countryOf(location?.country)
    ensure(Number.isSafeInteger(location?.id) && !ids.has(location.id) && country
      && (location.countryDescription == null || countryOf(location.countryDescription) === country),
    'a public posting has a missing or conflicting worksite')
    ids.add(location.id)
    ensure([location.cityName, location.provinceName].every(value => value == null || typeof value === 'string'),
      'a public posting has an invalid worksite label')
    return { id: location.id, country, cityId: location.cityId ?? null,
      city: location.cityName?.trim() || null, region: location.provinceName?.trim() || null }
  }).sort(recordsById)
}

const isOpenInIndia = row => row.status === 'open' && row.worksites.some(site => site.country === 'India')

const roleContent = job => ({
  description: job.jobDescription ?? null,
  publishedAt: job.publishedAt ?? null,
  updatedAt: job.updatedAt ?? null,
})

function publicationFields(timestamp) {
  const day = typeof timestamp === 'string' ? /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}:\d{2}$/.exec(timestamp)?.[1] : null
  if (!day) return {}
  // The native publication value supplies a calendar day without a time zone.
  const date = new Date(day)
  if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== day) return {}
  return { ...sourcePublicationDateFields(date), postingDatePrecision: 'day', sourcePostingDateIsExact: false }
}

async function readRoster(session) {
  const group = await session.read(WORKSITES, { orgId: ORG, siteId: SITE, locale: LOCALE })
  ensure(Array.isArray(group.jobsGroupedByCity), 'the declared worksite breakdown is missing')
  const groups = new Map(), locations = new Map()
  for (const site of group.jobsGroupedByCity) {
    ensure(site && typeof site.id === 'string' && site.id && site.id === site.label && !groups.has(site.id)
      && Number.isSafeInteger(site.jobCount) && site.jobCount > 0 && Array.isArray(site.locationRows) && site.locationRows.length,
    'the public worksite group is ambiguous')
    groups.set(site.id, { count: site.jobCount, matched: 0 })
    for (const location of site.locationRows) {
      ensure(Number.isSafeInteger(location?.id) && !locations.has(location.id), 'the public worksite ID is missing or repeated')
      locations.set(location.id, site)
    }
  }

  const rows = new Map()
  let total
  for (let offset = 0; offset < (total ?? 1); offset += PAGE_SIZE) {
    const page = await session.read(LISTING, { orgId: ORG, siteId: String(SITE), limit: PAGE_SIZE, offset,
      needStat: true, jobIdTopList: [], site: 'social', locale: LOCALE, customFields: {} })
    total ??= page.jobStats?.total
    ensure(page.jobStats?.orgId === ORG && Number.isSafeInteger(total) && total > 0 && total <= MAX_POSTINGS
      && page.jobStats.total === total && Array.isArray(page.jobs) && page.jobs.length === Math.min(PAGE_SIZE, total - offset),
    'the public listing page and reported count do not reconcile')
    for (const job of page.jobs) {
      ensure(job?.orgId === ORG && typeof job.id === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(job.id)
        && !rows.has(job.id) && typeof job.title === 'string' && job.title.trim()
        && ['open', 'pause', 'closed'].includes(job.status),
      'a public posting has an unresolved site, identity or status')
      const worksites = readWorksites(job.locations)
      const matchedGroups = new Set()
      for (const location of worksites) {
        const site = locations.get(location.id)
        ensure(site && (site.cityId == null ? countryOf(site.label) === location.country
          : site.cityId === location.cityId && site.label === location.city),
        'a public posting worksite conflicts with the published location filter')
        matchedGroups.add(site.id)
      }
      for (const id of matchedGroups) groups.get(id).matched++
      const row = { id: job.id, title: job.title, status: job.status, worksites }
      if (isOpenInIndia(row)) row.content = roleContent(job)
      rows.set(job.id, row)
    }
  }
  ensure(rows.size === total && [...groups.values()].every(group => group.count === group.matched),
    'the complete roster does not agree with the public worksite counts')
  return [...rows.values()].sort(recordsById)
}

async function readIndiaRole(session, row) {
  const detail = await session.read(ROLE, { orgId: ORG, siteId: SITE, jobId: row.id, locale: LOCALE })
  ensure(detail.id === row.id && detail.orgId === ORG && detail.title === row.title && detail.status === 'open'
    && isDeepStrictEqual(readWorksites(detail.locations), row.worksites)
    && isDeepStrictEqual(roleContent(detail), row.content), 'the public role does not match its listing')
  const description = typeof detail.jobDescription === 'string' ? plainNativeHTML(detail.jobDescription) : ''
  ensure(hasSourceDescription({ sourceDescription: description }), 'the public role description is missing')

  const india = row.worksites.filter(site => site.country === 'India')
  const labels = india.map(site => [...new Set([site.city, site.region, site.country].filter(Boolean))].join(', '))
  const location = [...new Set(labels)].join('; ')
  const city = india.every(site => site.city === india[0].city) ? india[0].city : null
  const sourceUrl = PUBLIC_BOARD + '#/job/' + row.id
  return {
    title: row.title.trim(), company: 'Klook', jobId: row.id, requisitionId: null, sourceUrl, applyUrl: sourceUrl,
    location, city, country: 'India', department: typeof detail.department?.name === 'string' ? detail.department.name.trim() || null : null,
    jobDescription: description, sourceDescription: description,
    postingDate: null, closingDate: null, nativePublishedAt: row.content.publishedAt,
    ...publicationFields(row.content.publishedAt),
    sourceDetailComplete: true, sourceListingComplete: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  }
}

export async function runCurrentInventory({ fetchImpl = globalThis.fetch, signal, now = () => new Date().toISOString() } = {}) {
  const deadline = AbortSignal.any([AbortSignal.timeout(90000), ...(signal ? [signal] : [])])
  const session = createPublicSession({ fetchImpl, signal: deadline })
  verifyOfficialLink(await session.read(CAREERS_URL))
  const board = await session.read(PUBLIC_BOARD) ?? await session.read(PUBLIC_BOARD)
  ensure(board, 'the anonymous careers session did not finish opening')
  verifyAnonymousBoard(board)
  const opening = await readRoster(session)
  const jobs = []
  for (const row of opening.filter(isOpenInIndia)) jobs.push(await readIndiaRole(session, row))
  const closing = await readRoster(session)
  ensure(isDeepStrictEqual(opening, closing), 'the public roster changed during collection')
  const verifiedEmpty = jobs.length === 0
  attachSourceObservationEvidence(jobs, { source: 'klook', recordKind: 'vacancy-rows',
    observedRecordCount: closing.length, observedVacancyCount: closing.length, sourceScopeComplete: false })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { ...jobs.nativeCollectionEvidence,
    openPostings: closing.filter(post => post.status === 'open').length, observedOpenIndiaPostings: jobs.length,
    matchingNativeRosters: true, lifecycleCleanupAllowed: false } })
  return attachInventoryEvidence(jobs, { status: verifiedEmpty ? 'verified-empty' : 'complete-inventory', surface: PUBLIC_BOARD + '#/jobs',
    firstParty: true, listingComplete: true, lifecycleCleanupAllowed: false, pagesFetched: session.pagesFetched(),
    reportedTotal: verifiedEmpty ? 0 : closing.length, indiaFacetCount: jobs.length, verifiedAt: now(),
    reason: verifiedEmpty ? 'The current Klook public listing and worksite filters reconcile with zero open India postings.'
      : 'Klook’s paired public listings and worksite filters agree with the verified India role details.',
  })
}
