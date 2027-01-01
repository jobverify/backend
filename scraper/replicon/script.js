import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import REPLICON_CATALOG from './catalog.js'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { authoredNativeLines } from '../../scraper-support/native-sources/firstPartyNativeHtml.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createCurrentDeclaredNativeRead, nativeContract } from '../../scraper-support/utils/currentDeclaredNativeRead.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { extractJobFilterSignals } from '../../src/utils/jobFilterSignals.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = REPLICON_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const REDIRECT_CAREERS_URL = PROVIDER_METADATA.redirectCareersUrl
export const SEARCH_PAGE_URL = PROVIDER_METADATA.genericSearchJobsUrl
export const SEARCH_API_URL = PROVIDER_METADATA.searchApiUrl
export const DEFAULT_COMPANY_QUERY_VALUE = PROVIDER_METADATA.searchApiCompanyName
export const PAGE_SIZE = 20

const publisher = PROVIDER_METADATA.upstreamCompanyName
const searchOrigin = new URL(SEARCH_PAGE_URL).origin
const apiBase = new URL('../', SEARCH_API_URL).href
const publicPortal = 'Kenexa'
const publisherAccount = 2458
const callback = 'CWS.jobs.jobCallback'
const facets = ['education', 'primary_state', 'primary_city', 'primary_category', 'travel', 'location_type']
const histogramQuery = key => 'count(string_custom_attribute["' + key + '"])'
const need = (condition, message) => nativeContract(condition, 'Replicon: ' + message)
const normalizeText = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const hasRepliconDuties = text =>
  /\bproduct support engineer (?:in|for) Replicon\b|\b(?:oversee|lead|manage|deliver|perform) (?:the |successful )?implementation(?:\s*\/\s*configuration)? of (?:their chosen )?Replicon\b/i.test(text)
const calendarDate = /^\d{4}-\d{2}-\d{2}$/

export function inferExperienceFromDescription(description) {
  const document = readNativeDocument(description ?? '')
  const text = document.text(document.nodes(node => node.tag === 'root')[0])
  const profile = extractJobFilterSignals({ description: text })?.experienceProfile
  if (profile?.confidence !== 'high' || !profile.evidence) return null
  return profile.minimumYears === 0 && profile.maximumYears === 0 ? 'No experience required' : profile.evidence
}

function canonicalPage(document, url) {
  return isDeepStrictEqual(document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
    .map(node => node.attrs.href), [url])
}

function verifyPublisher(html) {
  const document = readNativeDocument(html)
  need(canonicalPage(document, REDIRECT_CAREERS_URL)
    && activeHead(html).titles.some(title => title.endsWith(' | Deltek'))
    && document.nodes(node => node.tag === 'h1' && document.text(node) === 'Deltek Careers').length === 1
    && document.nodes(node => node.tag === 'a' && node.attrs.href === SEARCH_PAGE_URL && document.text(node) === 'Search Jobs').length === 1,
  'The Deltek careers page no longer declares the public jobs board')
}

function readBoard(html) {
  const document = readNativeDocument(html)
  need(canonicalPage(document, SEARCH_PAGE_URL)
    && document.nodes(node => node.tag === 'h1' && document.text(node) === 'Job Search Results').length === 1,
  'The Deltek jobs board identity changed')
  const scripts = document.nodes(node => node.tag === 'script' && !node.attrs.src
    && ['', 'text/javascript', 'application/javascript'].includes(node.attrs.type ?? '')).map(node => node.raw ?? '')
  const configurations = scripts.flatMap(script => [...script.matchAll(/^\s*var cws_opts\s*=\s*(\{[^\r\n]*?\});/gm)])
  need(configurations.length === 1, 'The public Deltek search configuration is missing or ambiguous')
  const config = JSON.parse(configurations[0][1])
  need(config.org === DEFAULT_COMPANY_QUERY_VALUE && config.smartPost_org === String(publisherAccount)
    && config.api === apiBase && config.job_detail_path === '/job'
    && scripts.some(script => /filters:\s*\[\s*"ats_portalid:Kenexa"\s*\]/.test(script)),
  'The native Deltek employer or public portal changed')
  const controls = document.nodes(node => node.tag === 'select' && node.attrs.name === 'education'
    && node.attrs['data-param'] === 'facet' && node.attrs['data-facet'] === 'education')
  need(controls.length === 1, 'The native country filter is missing or ambiguous')
  const india = document.nodes(node => node.tag === 'option' && node.attrs.value === 'India', controls[0])
  const count = india.length === 1 ? document.text(india[0]).match(/^India \((\d+)\)$/)?.[1] : undefined
  need(india.length === 0 || (count != null && Number.isSafeInteger(Number(count))), 'The native India option changed')
  return Number(count ?? 0)
}

export function buildSearchUrl({ offset = 0, india = false } = {}) {
  const url = new URL(SEARCH_API_URL)
  url.search = new URLSearchParams({
    callback,
    pageSize: String(PAGE_SIZE),
    offset: String(offset),
    companyName: DEFAULT_COMPANY_QUERY_VALUE,
    customAttributeFilter: (india ? 'education="India" AND ' : '') + 'ats_portalid="' + publicPortal + '"',
    orderBy: 'posting_publish_time desc',
    histogramfacets: JSON.stringify({ customAttributeHistogramFacets: facets.map(key => ({ key, stringValueHistogram: true })) }),
    histogramqueries: JSON.stringify(facets.map(key => ({ histogramQuery: histogramQuery(key) }))),
  }).toString()
  return url.href
}

function readSearchPage(body, { offset, india }) {
  const json = body.match(/^\s*CWS\.jobs\.jobCallback\(([\s\S]+)\);?\s*$/)?.[1]
  need(json, 'The Deltek search response did not use its public callback')
  const payload = JSON.parse(json)
  const { totalHits: total, searchResults, histogramResults } = payload
  need(Number.isSafeInteger(total) && total >= 0 && !payload.error && !payload.errors
    && Array.isArray(searchResults) && searchResults.length === Math.min(PAGE_SIZE, Math.max(0, total - offset)),
  'The public Deltek search page is incomplete')
  const histograms = histogramResults?.filter(entry => entry.field === histogramQuery('education')) ?? []
  const countries = histograms[0]?.values
  need(histograms.length === 1 && countries && typeof countries === 'object' && !Array.isArray(countries)
    && Object.values(countries).every(count => Number.isSafeInteger(count) && count >= 0)
    && Object.values(countries).reduce((sum, count) => sum + count, 0) === total
    && (!india || (countries.India ?? 0) === total),
  'The native country counts do not reconcile')
  const rows = searchResults.map(result => result.job)
  need(rows.every(row => row?.company_name === publisher && row.scout_orgid === publisherAccount
    && row.ats_portalid === publicPortal && Object.hasOwn(countries, row.education)
    && ((row.primary_country === 'IN') === (row.education === 'India'))
    && (!india || row.education === 'India')
    && Number.isSafeInteger(row.id) && row.id > 0 && /^\d+BR$/.test(row.ref) && row.clientid === row.ref),
  'A native row disagrees with its employer, country or requisition')
  return { total, countries, rows }
}

function applicationUrl(value) {
  const url = URL.parse(value)
  need(url?.origin === 'https://sjobs.brassring.com' && !url.username && !url.password && !url.hash
    && url.pathname === '/TGnewUI/Search/home/HomeWithPreLoad' && url.searchParams.get('PageType') === 'JobDetails'
    && url.searchParams.get('partnerid') === '25397' && url.searchParams.get('siteid') === '5259'
    && /^\d+$/.test(url.searchParams.get('jobid') ?? ''), 'The Deltek application URL does not identify a public requisition')
  return url.href
}

function readRole(html, row, scrapedAt) {
  const document = readNativeDocument(html)
  const postings = document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')
    .map(node => JSON.parse(node.raw)).filter(record => record['@type'] === 'JobPosting')
  const posting = postings[0]
  const address = posting?.jobLocation?.address
  need(canonicalPage(document, row.url)
    && isDeepStrictEqual(document.nodes(node => node.tag === 'h1').map(node => document.text(node)), [row.title])
    && postings.length === 1 && posting.title === row.title && posting.hiringOrganization?.name === publisher
    && posting.identifier?.name === publisher && posting.identifier.value === row.ref,
  'The public job detail does not match the Deltek requisition ' + row.ref)
  need(address?.addressCountry === 'IN' && address.addressLocality === row.primary_city && address.addressRegion === row.primary_state
    && Array.isArray(row.google_locations) && row.google_locations.length > 0
    && row.google_locations.every(location => location.country === 'IN')
    && Array.isArray(row.addtnl_locations) && row.addtnl_locations.every(location => location.country === 'IN'),
  'The public job detail does not confirm the India worksite for ' + row.ref)

  const postingDate = posting.datePosted
  const publication = new Date(postingDate)
  need(calendarDate.test(postingDate) && Number.isFinite(+publication) && postingDate === publication.toISOString().slice(0, 10)
    && postingDate === row.open_date?.slice(0, 10) && +publication <= Date.parse(scrapedAt),
  'The public job detail does not confirm the original posting date for ' + row.ref)
  const applyUrl = applicationUrl(row.seo_url)
  need(document.nodes(node => node.tag === 'a' && document.hasClass(node, 'apply-btn') && node.attrs.href === applyUrl).length === 1,
    'The public job detail no longer advertises the matching application for ' + row.ref)

  const roleLines = name => [...new Set(document.nodes(node => node.tag === 'div' && node.attrs['data-field'] === name
    && document.hasClass(node, 'jd-' + name)).flatMap(authoredNativeLines).map(normalizeText).filter(Boolean))]
  const duties = roleLines('responsibilities')
  if (!hasRepliconDuties(duties.join(' '))) return null
  const jobDescription = [...duties, ...roleLines('qualifications')].join('\n')
  const closingDate = posting.validThrough ?? null
  need(!closingDate || (Number.isFinite(Date.parse(closingDate)) && Date.parse(closingDate) >= Date.parse(scrapedAt.slice(0, 10))),
    'The published Deltek application deadline expired or changed for ' + row.ref)
  const city = address.addressLocality
  const state = address.addressRegion
  return {
    title: row.title, company: publisher, companyDomain: 'deltek.com', source: SOURCE, jobId: String(row.id), requisitionId: row.ref,
    city, state, country: 'India', location: [city, state, 'India'].join(', '),
    department: row.primary_category ?? null, employmentType: row.employment_type ?? null,
    sourceUrl: row.url, applyUrl, link: applyUrl, postingDate, closingDate, jobDescription,
    experienceRequired: inferExperienceFromDescription(jobDescription), publicExperienceChecked: true,
    sourceDetailComplete: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false, scrapedAt,
  }
}

const comparisonFields = ['id', 'ref', 'title', 'url', 'seo_url', 'description', 'primary_city', 'primary_state',
  'primary_country', 'google_locations', 'addtnl_locations', 'open_date', 'close_date', 'primary_category', 'employment_type']
const comparableRows = rows => rows.toSorted((a, b) => a.id - b.id).map(row => comparisonFields.map(field => row[field]))

export function createRepliconScraper() {
  return {
    async run(options = {}) {
      const { maxPages = 20, maxJobs = null, now = () => new Date().toISOString() } = options
      const scrapedAt = now()
      need(Number.isFinite(Date.parse(scrapedAt)) && Number.isSafeInteger(maxPages) && maxPages >= 0
        && (maxJobs === null || (Number.isSafeInteger(maxJobs) && maxJobs >= 0)), 'Invalid clock or caller limit')
      const allowed = new Set([REDIRECT_CAREERS_URL, SEARCH_PAGE_URL])
      const reader = createCurrentDeclaredNativeRead(SOURCE, url => allowed.has(url), options)
      const transport = options.fetchImpl ?? globalThis.fetch
      const firstHop = await boundedDeclaredPublicGet(CAREERS_URL, {
        signal: reader.signal, overflowError: Error('Replicon careers redirect exceeded the response budget'),
        fetchImpl: (url, request) => transport(url, { ...request, credentials: 'omit' }),
      })
      need(firstHop.url === CAREERS_URL && [301, 302, 307, 308].includes(firstHop.status)
        && firstHop.headers.location === REDIRECT_CAREERS_URL
        && !isHttpAccessChallenge({ headers: new Headers(firstHop.headers) }),
      'The official Replicon careers redirect no longer points to Deltek')
      verifyPublisher((await reader.read(REDIRECT_CAREERS_URL)).originalText)
      const advertisedIndia = readBoard((await reader.read(SEARCH_PAGE_URL)).originalText)
      async function search(offset, india) {
        const url = buildSearchUrl({ offset, india })
        allowed.add(url)
        return readSearchPage((await reader.read(url)).originalText, { offset, india })
      }

      const global = await search(0, false)
      const publisherIndiaTotal = global.countries.India ?? 0
      need(advertisedIndia === publisherIndiaTotal, 'The board and the current parent India search count disagree')
      const pageCount = Math.min(maxPages, Math.ceil(publisherIndiaTotal / PAGE_SIZE))
      async function readIndiaRows() {
        const rows = []
        for (let page = 0; page < pageCount; page++) {
          const result = await search(page * PAGE_SIZE, true)
          need(result.total === publisherIndiaTotal, 'The parent India search count changed during pagination')
          rows.push(...result.rows)
        }
        need(new Set(rows.map(row => row.id)).size === rows.length && new Set(rows.map(row => row.ref)).size === rows.length,
          'The parent India search repeated a vacancy across pages')
        return rows
      }

      const rows = await readIndiaRows()
      const jobs = []
      for (const row of rows) {
        if (maxJobs !== null && jobs.length === maxJobs) break
        if (!/\bReplicon\b/i.test(row.description ?? '')) continue
        const role = URL.parse(row.url)
        need(role?.origin === searchOrigin && !role.username && !role.password && !role.search && !role.hash
          && new RegExp('^/job/' + row.id + '/[a-z0-9-]+/$').test(role.pathname), 'A Deltek job URL disagrees with its native vacancy ID')
        allowed.add(role.href)
        const job = readRole((await reader.read(role.href)).originalText, row, scrapedAt)
        if (job) jobs.push(job)
      }

      const closingRows = await readIndiaRows()
      const closing = await search(0, false)
      need(isDeepStrictEqual(global.countries, closing.countries)
        && isDeepStrictEqual(comparableRows(rows), comparableRows(closingRows)),
      'The parent India roster changed while verifying role details')

      attachSourceObservationEvidence(jobs, {
        source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: jobs.length,
        observedVacancyCount: jobs.length, sourceScopeComplete: false,
      })
      Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
        ...jobs.nativeCollectionEvidence, publisherTotal: global.total, publisherIndiaTotal,
        checkedPublisherIndiaRows: rows.length, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
      } })
      return attachInventoryEvidence(jobs, {
        status: 'coverage-gap', surface: SEARCH_PAGE_URL, firstParty: true, listingComplete: false,
        lifecycleCleanupAllowed: false, pagesFetched: reader.pages.length + 1, verifiedAt: scrapedAt,
        reason: 'Deltek publishes a parent India roster. Its role details can confirm individual Replicon roles, but its public board has no Replicon inventory filter.',
      })
    },
  }
}

export const run = (options = {}) => createRepliconScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
