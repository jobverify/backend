import { parseExpressionAt } from 'acorn'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

import { nativeCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, activeIframeSources, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { normalizeCity } from '../../scraper-support/utils/cityNormalizer.js'
import { nativeContract } from '../../scraper-support/utils/currentDeclaredNativeRead.js'
import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { parseJavaScriptLiteral } from '../../scraper-support/utils/safeLiteral.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { getValidIndiaCityForJob } from '../../src/utils/publicJobLocationScope.js'
import { VSERVE_EBUSINESS_SOLUTIONS_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = VSERVE_EBUSINESS_SOLUTIONS_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn

const ZOHO_ORIGIN = 'https://recruit.zoho.com'
const TENANT_ORIGIN = 'https://vservesolution.zohorecruit.com'
const PORTAL_PATH = '/recruit/Portal.na'
const DETAIL_PATH = '/recruit/PortalDetail.na'
const CAREERS_TITLE = 'Current Job Openings and Opportunities in Vserve Ebusiness Solutions'
const EMPLOYER = 'vserve ebusiness solutions india private limited'
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const check = (condition, message) => nativeContract(condition, COMPANY + ': ' + message)

const portalRoute = (value, pathname, keys, base) => {
  try {
    const url = new URL(value, base)
    if (![ZOHO_ORIGIN, TENANT_ORIGIN].includes(url.origin) || url.pathname !== pathname
      || url.username || url.password || url.hash || url.searchParams.size !== keys.length
      || keys.some(key => url.searchParams.getAll(key).length !== 1 || !url.searchParams.get(key))) return null
    return url
  } catch {
    return null
  }
}

export const extractEmbeddedZohoPortalUrl = (html = '') => {
  const portals = activeIframeSources(html, { allowLazySrc: true })
    .map(href => portalRoute(href, PORTAL_PATH, ['iframe', 'digest']))
    .filter(url => url?.searchParams.get('iframe') === 'false')
  return portals.length === 1 ? portals[0].href : null
}

export const hasOfficialCareersSignal = (html = '') =>
  activeHead(html).titles.includes(CAREERS_TITLE) && Boolean(extractEmbeddedZohoPortalUrl(html))

const fetchZohoDocument = async (url, options) => {
  const init = { ...options, redirect: 'manual', credentials: 'omit' }
  const response = await fetch(url, init)
  const requested = new URL(url)
  if (response.status !== 302 || requested.origin !== ZOHO_ORIGIN) return response

  const location = response.headers.get('location')
  if (!location) return response
  const tenantUrl = new URL(location, url)
  if (tenantUrl.origin !== TENANT_ORIGIN || tenantUrl.pathname !== requested.pathname
    || tenantUrl.username || tenantUrl.password || tenantUrl.hash
    || tenantUrl.searchParams.size !== requested.searchParams.size
    || [...requested.searchParams].some(([key, value]) => tenantUrl.searchParams.get(key) !== value)) return response

  await response.body?.cancel()
  return fetch(tenantUrl, init)
}

const defaultFetchText = (url, { signal } = {}) => fetchTextWithRetry(url, {
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  },
  label: SOURCE,
  fetchImpl: fetchZohoDocument,
  signal,
  timeoutMs: 15000,
})

const fetchTextOrBlocked = async (fetchText, url, label, signal) => {
  try {
    return await fetchText(url, { signal })
  } catch (error) {
    const seen = new Set()
    for (let cause = error; cause && !seen.has(cause); cause = cause.cause) {
      if ([307, 403, 429].includes(Number(cause.status))) {
        throw Object.assign(new Error(COMPANY + ' ' + label + ' is currently blocked by upstream access controls', { cause: error }), {
          code: 'VSERVE_CAREERS_BLOCKED',
          failureKind: 'blocked_or_access_denied',
          softFailure: true,
          upstreamOutage: true,
          abortRetries: true,
        })
      }
      seen.add(cause)
    }
    throw error
  }
}

const readPortalTable = html => {
  const document = readNativeDocument(html)
  const tables = document.nodes(node => node.tag === 'table' && node.attrs.id === 'zr-joblist-container'
    && document.hasClass(node, 'jobListTable'))
  const [table] = tables
  if (tables.length !== 1) return null

  const headers = document.nodes(node => node.tag === 'tr' && node.attrs.id === 'zr-joblist-header', table)
  const [header] = headers
  if (headers.length !== 1 || !/^\d+$/.test(header.attrs['data-wid'] ?? '')) return null
  const columns = document.nodes(node => node.tag === 'th', header).map(document.text)
  if (columns.join('|') !== 'Posting Title|Job Type|Date Opened|City') return null
  return { document, table, header, widgetId: header.attrs['data-wid'] }
}

export const hasZohoJobPortalSignal = (html = '') => Boolean(readPortalTable(html))

const zohoPostingDate = value => {
  const [, month, day, year] = clean(value).match(/^(\d{2})\/(\d{2})\/(\d{4})$/) ?? []
  if (!year) return null
  const date = [year, month, day].join('-')
  const parsed = new Date(date)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null
}

export const extractPortalListings = (html = '', portalUrl = '') => {
  const snapshot = readPortalTable(html)
  check(snapshot, 'embedded Zoho portal no longer matches the verified public job table')
  const { document, table, header, widgetId } = snapshot
  const rows = document.nodes(node => node.tag === 'tr' && node !== header, table)
  const links = new Set(document.nodes(node => node.tag === 'a' && document.hasClass(node, 'jobdetail')))
  const pagination = document.nodes(node => ['a', 'button'].includes(node.tag)
    && (/\b(?:next|prev)\b/i.test(node.attrs.rel ?? '')
      || /\b(?:next|previous|load more)\b/i.test(node.attrs['aria-label'] ?? '')
      || /[?&](?:page|offset|pageNo|pageSize)=/i.test(node.attrs.href ?? '')))
  check(rows.length > 0 && links.size === rows.length && !pagination.length,
    'embedded Zoho table lacks an enumerable public roster')

  const ids = new Set()
  const digest = new URL(portalUrl).searchParams.get('digest')
  return rows.map(row => {
    const jobId = row.attrs['data-rowid']
    const cells = document.nodes(node => node.tag === 'td', row)
    const jobLinks = document.nodes(node => links.has(node), row)
    const [anchor] = jobLinks
    const detailUrl = portalRoute(anchor?.attrs.href, DETAIL_PATH, ['iframe', 'digest', 'jobid', 'widgetid', 'embedsource'], portalUrl)
    check(/^\d+$/.test(jobId ?? '') && row.attrs.id === 'zr-joblist-detail_' + jobId
      && document.hasClass(row, 'jobDetailRow') && row.attrs['data-wid'] === widgetId && !ids.has(jobId)
      && cells.length === 4 && jobLinks.length === 1 && cells[0].children.includes(anchor)
      && detailUrl?.searchParams.get('iframe') === 'true' && detailUrl.searchParams.get('digest') === digest
      && detailUrl.searchParams.get('jobid') === jobId && detailUrl.searchParams.get('widgetid') === widgetId
      && detailUrl.searchParams.get('embedsource') === 'CareerSite', 'Zoho roster contains a duplicate or invalid role route')
    ids.add(jobId)
    const [title, employmentType, openedOn, city] = cells.map(document.text)
    check(title && employmentType && city && zohoPostingDate(openedOn), 'Zoho roster contains incomplete role fields')
    return { jobId, title, employmentType, openedOn, city, detailUrl: detailUrl.href }
  })
}

const readZohoJobData = html => {
  const scripts = readNativeDocument(html).nodes(node => node.tag === 'script' && !node.attrs.src
    && (!node.attrs.type || node.attrs.type === 'text/javascript'))
  const assignments = scripts.flatMap(({ raw = '' }) =>
    [...raw.matchAll(/(?:^|[;\n])\s*(?:var\s+)?data\s*=\s*(?=\{)/g)].map(match => ({
      raw, start: match.index + match[0].length,
    })))
  if (assignments.length !== 1) return null
  const [{ raw, start }] = assignments
  try {
    const expression = parseExpressionAt(raw, start, { ecmaVersion: 'latest' })
    return expression.type === 'ObjectExpression' && /^\s*;/.test(raw.slice(expression.end))
      ? parseJavaScriptLiteral(raw.slice(start, expression.end))
      : null
  } catch {
    return null
  }
}

export const extractZohoJobDetail = (html = '', detailUrl = '') => {
  const data = readZohoJobData(html)
  if (!data) return null

  const findField = label => Array.isArray(data.jobOtherDetails)
    ? clean(data.jobOtherDetails.find(field => field?.fieldLabel === label)?.value)
    : ''
  const description = Array.isArray(data.jobDescriptionDetails)
    ? data.jobDescriptionDetails.find(field => field?.richText?.fieldLabel === 'Job Description')?.richText?.value
    : null
  const jobDescription = clean(extractActiveDescription(description))
  const department = jobDescription.match(/\bDepartment\s+(.+?)(?=\s+(?:Reports To|Job Summary|Key Responsibilities|Required Skills|Education)\b|$)/i)?.[1]
  return {
    title: clean(data.jobTitle),
    headerName: clean(data.headerName),
    employer: clean(data.companyName).toLowerCase(),
    jobId: clean(data.jobId),
    widgetId: clean(data.widgetId),
    embedSource: clean(data.embedsource),
    postingDate: zohoPostingDate(data.postedOn),
    location: clean(data.location),
    city: findField('City') || clean(data.location),
    state: findField('State/Province') || null,
    country: nativeCountryName(data.country),
    employmentType: clean(data.jobType),
    acceptsApplications: clean(data.applyName) === 'Apply Now',
    department: department || null,
    jobDescription,
    sourceUrl: detailUrl,
    applyUrl: detailUrl,
    link: detailUrl,
  }
}

const qualifyJob = (listing, detail, scrapedAt) => {
  const url = new URL(listing.detailUrl)
  const title = clean(listing.title).toLowerCase()
  if (!detail || detail.employer !== EMPLOYER || detail.jobId !== listing.jobId
    || detail.widgetId !== url.searchParams.get('widgetid') || detail.embedSource !== 'CareerSite'
    || detail.title.toLowerCase() !== title || detail.headerName.toLowerCase() !== title
    || !detail.acceptsApplications || !detail.country || !detail.jobDescription
    || detail.jobDescription.toLowerCase() === title
    || detail.city.toLowerCase() !== listing.city.toLowerCase()
    || detail.postingDate !== zohoPostingDate(listing.openedOn)) return null

  if (detail.country !== 'India') return { job: null }
  const city = getValidIndiaCityForJob({ city: normalizeCity(detail.city) || detail.city, country: detail.country })
  if (!city) return null

  return { job: {
    title: detail.title,
    company: COMPANY,
    location: [city, detail.state, detail.country].filter((part, index, parts) => part && parts.indexOf(part) === index).join(', '),
    city,
    state: detail.state,
    country: detail.country,
    employmentType: detail.employmentType || listing.employmentType,
    remoteStatus: null,
    jobDescription: detail.jobDescription,
    department: detail.department,
    postingDate: detail.postingDate,
    sourceUrl: detail.sourceUrl,
    applyUrl: detail.applyUrl,
    link: detail.link,
    jobId: listing.jobId,
    requisitionId: listing.jobId,
    source: SOURCE,
    scrapedAt,
  } }
}

const rosterSignature = listings => JSON.stringify([...listings].sort((a, b) => a.jobId.localeCompare(b.jobId)))

export const createVserveEbusinessSolutionsScraper = ({ now = () => new Date().toISOString() } = {}) => ({
  async run({ fetchText = defaultFetchText, signal } = {}) {
    const budget = AbortSignal.any([AbortSignal.timeout(90000), ...(signal ? [signal] : [])])
    const load = (url, label) => {
      budget.throwIfAborted()
      return fetchTextOrBlocked(fetchText, url, label, budget)
    }
    const careersHtml = await load(CAREERS_URL, 'careers route')
    const portalUrl = extractEmbeddedZohoPortalUrl(careersHtml)
    check(activeHead(careersHtml).titles.includes(CAREERS_TITLE) && portalUrl,
      'verified first-party careers page no longer matches the trusted public careers contract')

    const readRoster = async () => extractPortalListings(await load(portalUrl, 'embedded Zoho portal'), portalUrl)
    const listings = await readRoster()
    const scrapedAt = now()
    const jobs = []
    let heldRecords = 0
    for (const listing of listings) {
      if (fetchText === defaultFetchText) await delay(250, undefined, { signal: budget })
      const detailHtml = await load(listing.detailUrl, 'embedded Zoho detail page')
      const result = qualifyJob(listing, extractZohoJobDetail(detailHtml, listing.detailUrl), scrapedAt)
      if (!result) heldRecords++
      else if (result.job) jobs.push(result.job)
    }
    const closing = await readRoster()
    check(rosterSignature(listings) === rosterSignature(closing), 'closing Zoho roster changed during extraction')

    const listingComplete = heldRecords === 0
    jobs.sort((left, right) => left.title.localeCompare(right.title))
    attachSourceObservationEvidence(jobs, {
      source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: listings.length,
      observedVacancyCount: listings.length, sourceScopeComplete: false,
    })
    return attachInventoryEvidence(jobs, {
      status: listingComplete ? jobs.length ? 'complete-inventory' : 'verified-empty' : 'coverage-gap',
      surface: CAREERS_URL, firstParty: true, listingComplete, lifecycleCleanupAllowed: false,
      pagesFetched: listings.length + 3, reportedTotal: listingComplete && !jobs.length ? 0 : listings.length,
      indiaFacetCount: listingComplete ? jobs.length : null,
      verifiedAt: scrapedAt, reason: listingComplete ? 'vserve-reconciled-zoho-roster' : 'vserve-zoho-role-verification-incomplete',
    })
  },
})

export const run = async (options = {}) => createVserveEbusinessSolutionsScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
