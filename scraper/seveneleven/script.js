import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { readLiteralModel } from '../../scraper-support/native-sources/literalModel.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { nativeContract } from '../../scraper-support/utils/currentDeclaredNativeRead.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'seveneleven'
export const CAREER_PAGE_URL = 'https://careers.7-eleven.com/search-jobs?l=India'
export const GENERAL_JOB_BOARD_URL = 'https://careers.7-eleven.com/jobs'
export const CORPORATE_SUPPORT_URL = 'https://careers.7-eleven.com/corporate-support'

const SITE_NAME = 'Careers at 7-Eleven'
const BOARD_TITLE = 'Search Job Openings at 7-Eleven'
const CORPORATE_TITLE = 'Corporate Support Careers at 7-Eleven'
const EXPECTED_BOARD_COUNTRIES = ['Canada', 'United States']
const CORPORATE_LOCATIONS = ['Irving, TX', 'Enon, OH']

const check = (condition, message) => nativeContract(condition, '7-Eleven: ' + message)
const normalizeWhitespace = value => String(value ?? '').replace(/\s+/g, ' ').trim()

export const buildSearchUrl = () => CAREER_PAGE_URL

export const pageIndicatesIndiaFalsePositive = html => {
  const normalized = normalizeWhitespace(html).toLowerCase()
  const hasExactIndiaLocation = /,\s*india(?:\s*<\/|\s*<|\s*$|\s*,)/i.test(String(html ?? ''))
  return normalized.includes('job results found in india') && normalized.includes('indiana')
    && normalized.includes('/job/') && !hasExactIndiaLocation
}

const publisher = (html, title, canonical) => {
  const document = readNativeDocument(html)
  const head = activeHead(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const sites = document.nodes(node => node.tag === 'meta' && node.attrs.property === 'og:site_name')
  check(head.titles.length === 1 && head.titles[0] === title && sites.length === 1
    && sites[0].attrs.content === SITE_NAME && !document.nodes(node => node.tag === 'base').length
    && (!canonical || canonicals.length === 1 && canonicals[0].attrs.href === canonical),
  'the original careers publisher identity changed')
  return document
}

const declares = (document, origin, target, label) => document.nodes(node => node.tag === 'a'
  && label.test(document.text(node)) && URL.canParse(node.attrs.href, origin) && new URL(node.attrs.href, origin).href === target
  && !Object.keys(node.attrs).some(key => key.startsWith('on'))).length > 0

const readBoardScope = html => {
  const document = publisher(html, BOARD_TITLE, GENERAL_JOB_BOARD_URL)
  check(document.nodes(node => node.tag === 'h1' && document.text(node) === 'Open Jobs').length === 1,
    'the declared board no longer exposes its public job results')
  check(declares(document, GENERAL_JOB_BOARD_URL, CORPORATE_SUPPORT_URL, /Corporate Support/i),
    'the general jobs board no longer declares the verified Corporate Support page')

  const scripts = document.nodes(node => node.tag === 'script' && !node.attrs.src
    && /^\s*window\.__PRELOAD_STATE__\s*=/.test(node.raw ?? ''))
  check(scripts.length === 1, 'the public board data declaration changed')
  const rawState = /^\s*window\.__PRELOAD_STATE__\s*=\s*(\{[\s\S]+?\})\s*;\s*window\.__BUILD__\s*=/.exec(scripts[0].raw)?.[1]
  check(rawState, 'the published board state boundary changed')
  let jobSearch
  try { ({ jobSearch } = readLiteralModel(rawState).value) } catch { check(false, 'the published board model is malformed') }
  check(jobSearch?.isCustomRoute === false && jobSearch.isLoading === false
    && jobSearch.params?.filter && typeof jobSearch.params.filter === 'object' && !Array.isArray(jobSearch.params.filter)
    && Object.keys(jobSearch.params.filter).length === 0
    && Number.isSafeInteger(jobSearch.totalJob) && jobSearch.totalJob > 0
    && Array.isArray(jobSearch.facets) && Array.isArray(jobSearch.jobs) && jobSearch.jobs.length > 0,
  'the public job board no longer provides a populated unfiltered result')

  const fields = jobSearch.facets.filter(facet => facet?.field === 'country' && facet.alias === 'Country')
  check(fields.length === 1 && Array.isArray(fields[0].facet_field_keyvalue), 'the public country facet changed')
  const countries = fields[0].facet_field_keyvalue.map(entry => ({
    country: entry?.original_value, label: entry?.custom_value, count: entry?.doc_count,
  }))
  check(countries.length === EXPECTED_BOARD_COUNTRIES.length
    && EXPECTED_BOARD_COUNTRIES.every(country => countries.some(entry => entry.country === country))
    && countries.every(entry => entry.label === entry.country && Number.isSafeInteger(entry.count) && entry.count > 0)
    && countries.reduce((total, entry) => total + entry.count, 0) === jobSearch.totalJob
    && jobSearch.jobs.every(job => Array.isArray(job?.locations) && job.locations.length > 0
      && job.locations.every(location => EXPECTED_BOARD_COUNTRIES.includes(location?.country))),
  'the public job board country scope changed and requires fresh India authority review')

  return {
    url: GENERAL_JOB_BOARD_URL, reportedBoardTotal: jobSearch.totalJob, sampleSize: jobSearch.jobs.length,
    countryFacets: countries.map(({ country, count }) => ({ country, count })),
  }
}

const readCorporateScope = html => {
  const document = publisher(html, CORPORATE_TITLE, CORPORATE_SUPPORT_URL)
  const headings = document.nodes(node => /^h[1-6]$/.test(node.tag)).map(node => document.text(node))
  check(CORPORATE_LOCATIONS.every(location => headings.includes(location))
    && !document.nodes(node => node.tag === 'a' && /\b(?:India|Bangalore|Bengaluru|Global Solution Center)\b/i
      .test(document.text(node) + ' ' + (node.attrs.href || ''))).length,
  'Corporate Support recruiting authority changed and requires fresh India scope review')
  return { url: CORPORATE_SUPPORT_URL, declaredLocations: CORPORATE_LOCATIONS }
}

const defaultFetchPage = (url, { fetchImpl, signal }) => boundedDeclaredPublicGet(url, {
  signal,
  overflowError: new Error('7-Eleven public response exceeds the document byte limit'),
  fetchImpl: (request, init) => fetchImpl(request, { ...init, credentials: 'omit', cache: 'no-store' }),
})

const readPage = async (url, options, { archivedSearch = false } = {}) => {
  const { fetchPage, fetchImpl, signal } = options
  signal?.throwIfAborted()
  const page = await fetchPage(url, { fetchImpl, signal })
  signal?.throwIfAborted()
  const headers = new Headers(page.headers)
  const response = { status: page.status, url: page.url, headers, body: null }
  if (!(archivedSearch && page.status === 404 && page.url === url && !isHttpAccessChallenge(response))) {
    await requireNativeHttpResponse(response, url, { signal, context: '7-Eleven public careers document unavailable' })
  }
  const mime = headers.get('content-type')
  check(!mime || /^text\/html(?:;|$)/i.test(mime), 'the public careers response has unexpected content')
  const html = typeof page.bodyBase64 === 'string'
    ? new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(page.bodyBase64, 'base64'))
    : page.html
  check(typeof html === 'string', 'the public careers response body is unavailable')
  if (/<title[^>]*>\s*(?:Just a moment|Attention Required|Access Denied|Robot Check|Verify you are human)/i.test(html)
    || /\/cdn-cgi\/challenge-platform|id=["']challenge-form["']/i.test(html)) {
    throw Object.assign(new Error('7-Eleven public careers document returned an access challenge'), {
      softFailure: true, upstreamOutage: true, abortRetries: true, accessChallenge: true,
      failureKind: 'blocked_or_access_denied', sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    })
  }
  return { html, status: page.status }
}

const holdIndia = ({ searchStatus, board, corporate, verifiedAt }) => {
  const jobs = []
  attachSourceObservationEvidence(jobs, {
    source: SOURCE, recordKind: 'hiring-signals', observedRecordCount: board && corporate ? 2 : 0,
    observedVacancyCount: 0, sourceScopeComplete: false,
  })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', {
    configurable: true,
    value: { ...jobs.nativeCollectionEvidence, lifecycleCleanupAllowed: false, configuredIndiaSearchStatus: searchStatus,
      generalBoard: board ?? null, corporateSupport: corporate ?? null },
  })
  return attachInventoryEvidence(jobs, {
    status: 'coverage-gap', surface: CAREER_PAGE_URL, firstParty: true, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched: board ? 3 : 1, verifiedAt,
    reason: board ? 'retired-india-search-and-north-american-board-scope-india-authority-unverified'
      : 'legacy-indiana-search-match-india-authority-unverified',
  })
}

export const createSevenElevenScraper = ({ now = () => new Date().toISOString() } = {}) => ({
  async run({ fetchPage, fetchText, fetchImpl = globalThis.fetch, signal, now: overrideNow } = {}) {
    const readOptions = {
      fetchPage: fetchPage ?? (fetchText ? async (url, options) => ({ status: 200, url, html: await fetchText(url, options) }) : defaultFetchPage),
      fetchImpl, signal,
    }
    const search = await readPage(CAREER_PAGE_URL, readOptions, { archivedSearch: true })
    if (search.status === 200) {
      check(pageIndicatesIndiaFalsePositive(search.html), 'careers page no longer matches the expected India false-positive flow')
      return holdIndia({ searchStatus: search.status, verifiedAt: (overrideNow || now)() })
    }

    const archived = publisher(search.html, 'Page Not Found | 7-Eleven Careers')
    check(archived.nodes(node => /^h[1-6]$/.test(node.tag) && archived.text(node) === '404').length
      && declares(archived, CAREER_PAGE_URL, GENERAL_JOB_BOARD_URL, /Browse All Jobs/i),
    'the branded India search retirement or job-board handoff changed')

    const board = readBoardScope((await readPage(GENERAL_JOB_BOARD_URL, readOptions)).html)
    const corporate = readCorporateScope((await readPage(CORPORATE_SUPPORT_URL, readOptions)).html)
    return holdIndia({ searchStatus: search.status, board, corporate, verifiedAt: (overrideNow || now)() })
  },
})

export const run = (options = {}) => createSevenElevenScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
