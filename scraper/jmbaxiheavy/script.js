import PROVIDER_METADATA from './catalog.js'
export { PROVIDER_METADATA }
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { createJmBaxiRead } from './nativeRead20261221.js'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'jmbaxiheavy'
export const COMPANY = 'JM Baxi Heavy'
export const HOMEPAGE_URL = 'https://www.jmbaxi.com/'
export const CAREERS_URL = 'https://www.jmbaxi.com/career/'
export const JOB_SEARCH_URL = 'https://www.jmbaxi.com/career/job-search.html'
export const JOB_LIST_URL =
  'https://www.jmbaxi.com/career/job-list.html?home_action=home_search&home_department=Engineering'
export const JOB_LIST_POST_URL = JOB_LIST_URL
export const RESUME_SUBMIT_URL =
  'https://jmbone.darwinbox.in/ms/candidate/careers/others?apply=1'

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const CAREERS_PAGE_SIGNALS = [
  '<title>careers | j m baxi</title>',
  'harboring talent, fostering careers',
  'explore, engage, excel',
  'job search',
]

const JOB_LIST_SHELL_SIGNALS = [
  'explore your future with j m baxi group',
  'thanks for checking out our job openings',
  "action: 'joblist'",
  RESUME_SUBMIT_URL,
]

const normalizeWhitespace = (value) =>
  String(value ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;|â€™|â€˜|’|‘/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const normalizePage = (value) => normalizeWhitespace(value).toLowerCase()

const hasAllSignals = (html, signals) => {
  const raw = String(html ?? '').toLowerCase()
  const page = normalizePage(html)
  return signals.every((signal) => raw.includes(signal) || page.includes(signal))
}

const coercePageResponse = (page, url) => {
  if (typeof page === 'string') {
    return {
      status: 200,
      url,
      headers: {},
      html: page,
    }
  }

  return {
    status: Number(page?.status ?? 200),
    url: page?.url || url,
    headers: page?.headers || {},
    html: String(page?.html ?? ''),
  }
}

export const hasOfficialHomepageSignal = (html) => {
  const page = normalizePage(html)

  return page.includes('home | j m baxi')
    && (
      page.includes('welcome to j m baxi group')
      || page.includes('j m baxi group, founded in 1916')
      || page.includes('founded in 1916')
    )
    && (
      page.includes('creating opportunities')
      || page.includes("india's maritime and trade landscape")
    )
}

export const hasCareersPageSignal = (html) => hasAllSignals(html, CAREERS_PAGE_SIGNALS)

export const hasJobSearchPageSignal = (html) => {
  const page = normalizePage(html)
  const raw = String(html ?? '')
  if (page.includes('job search | j m baxi') && page.includes('land your dream job')
    && /<form\b[^>]*action=["']job-list\.html["'][^>]*method=["']post["']/i.test(raw)
    && /<input\b[^>]*name=["']home_action["'][^>]*value=["']home_search["']/i.test(raw)
    && /<select\b[^>]*name=["']home_department["']/i.test(raw)
    && /<select\b[^>]*name=["']home_location_city["']/i.test(raw)) return true

  return page.includes('job search | j m baxi')
    && page.includes('land your dream job')
    && page.includes('select department')
    && (
      page.includes('select department engineering')
      || page.includes('select department operations')
      || page.includes('find authentic jobs')
    )
    && (
      page.includes('select location navi mumbai')
      || page.includes('find authentic jobs')
      || page.includes('j m baxi prides itself')
    )
}

export const hasJobListShellSignal = (html) => {
  const raw = String(html ?? '').toLowerCase()
  const page = normalizePage(html)

  return (
    raw.includes('<title>job search | j m baxi</title>')
    || raw.includes('<title>job list | j m baxi</title>')
    || page.includes('job search | j m baxi')
    || page.includes('job list | j m baxi')
  ) && /\bvar\s+home_department\s*=\s*(["'])engineering\1\s*;/i.test(raw)
    && hasAllSignals(html, JOB_LIST_SHELL_SIGNALS)
}

export const buildJobListRequestBody = ({
  searchByText = '',
  selectedDesignationOpt = [],
  selectedDepartmentOpt = ['Engineering'],
  selectedLocationOpt = [],
  page = 1,
} = {}) => {
  const body = new URLSearchParams({ action: 'joblist', search_by_text: searchByText })
  for (const [key, values] of Object.entries({ selectedDesignationOpt, selectedDepartmentOpt, selectedLocationOpt })) {
    for (const value of values) body.append(`${key}[]`, value)
  }
  body.append('page', String(page))
  return body.toString()
}

const explicitZero = value => value === 0 || value === '0'

export const isVerifiedNoJobsResponse = (payload = {}) =>
  String(payload?.jobshtml ?? '').toLowerCase().includes('no-data-found')
  && explicitZero(payload?.totalPages)
  && (payload?.totalRecords == null || explicitZero(payload.totalRecords))

export const createJmBaxiHeavyScraper = () => ({
  async run(options = {}) {
    const { fetchText, fetchJson, signal } = options
    const audit = { source: SOURCE, configuredDepartment: 'Engineering', sourceScopeComplete: false,
      companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false, receipts: [], response: null }
    const read = createJmBaxiRead(options, audit.receipts)
    const text = url => read(url, 'html', { headers: { 'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' } }, fetchText)
    try {
      const homepage = coercePageResponse(await text(HOMEPAGE_URL), HOMEPAGE_URL)
      if (homepage.status !== 200 || !hasOfficialHomepageSignal(homepage.html)) {
        throw new Error('JM Baxi Heavy verified official homepage no longer matches the known public surface')
      }

      const careersPage = coercePageResponse(await text(CAREERS_URL), CAREERS_URL)
      if (careersPage.status !== 200 || !hasCareersPageSignal(careersPage.html)) {
        throw new Error('JM Baxi Heavy verified careers page no longer matches the known public surface')
      }

      const jobSearchPage = coercePageResponse(await text(JOB_SEARCH_URL), JOB_SEARCH_URL)
      if (jobSearchPage.status !== 200 || !hasJobSearchPageSignal(jobSearchPage.html)) {
        throw new Error('JM Baxi Heavy verified job search page no longer matches the known public surface')
      }

      const jobListPage = coercePageResponse(await text(JOB_LIST_URL), JOB_LIST_URL)
      if (jobListPage.status !== 200 || !hasJobListShellSignal(jobListPage.html)) {
        throw new Error('JM Baxi Heavy verified job list shell no longer matches the known public surface')
      }

      const response = await read(JOB_LIST_POST_URL, 'json', {
        method: 'POST',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json, text/javascript, */*; q=0.01',
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest',
          Referer: JOB_LIST_URL,
        },
        body: buildJobListRequestBody(),
      }, fetchJson)
      audit.response = response

      if (!isVerifiedNoJobsResponse(response)) {
        throw new Error('JM Baxi Heavy public job board now exposes public job postings')
      }

      signal?.throwIfAborted()
      audit.engineeringReportedTotal = explicitZero(response.totalRecords) ? 0 : null
      audit.engineeringEmptyPageObserved = true
      const jobs = []
      Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: audit })
      return attachInventoryEvidence(jobs, {
        status: 'discovery-only', surface: JOB_LIST_POST_URL, firstParty: true, listingComplete: false,
        lifecycleCleanupAllowed: false, pagesFetched: 1, reportedTotal: null, indiaFacetCount: null, verifiedAt: new Date().toISOString(),
        reason: 'Engineering-query-empty-company-inventory-and-country-scope-unverified',
      })
    } catch (error) {
      if (signal?.aborted) throw signal.reason
      Object.assign(error, { abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false })
      if (!error.failureKind && !error.nativeResponse) error.failureKind = 'parser_or_contract_error'
      Object.defineProperty(error, 'nativeCollectionEvidence', { configurable: true, value: audit })
      throw error
    }
  },
})

export const run = async (options = {}) => createJmBaxiHeavyScraper().run(options)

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
