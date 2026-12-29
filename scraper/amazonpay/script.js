import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  BASE_URL,
  DEFAULT_PAGE_SIZE,
  extractPaginationSummary,
  extractSearchResults,
} from '../amazon/script.js'
import { loadConfig } from '../../scraper-support/utils/loadConfig.js'

import { AMAZON_PAY_CATALOG } from './catalog.js'
import {createConfiguredPublicRead} from './currentPublicRead20261220.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const config = loadConfig(currentDir)

export const SOURCE = AMAZON_PAY_CATALOG.source
export const COMPANY = AMAZON_PAY_CATALOG.companyName
export const OFFICIAL_BRAND_NAME = AMAZON_PAY_CATALOG.officialBrandName
export const VERIFIED_ON = AMAZON_PAY_CATALOG.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = AMAZON_PAY_CATALOG.verifiedSurfaceSummary
export const PROVIDER_METADATA = AMAZON_PAY_CATALOG
export const SEARCH_QUERY = 'Amazon Pay'
export const SEARCH_COUNTRY_CODE = 'IND'
export const SEARCH_PAGE_URL = AMAZON_PAY_CATALOG.companyCareerPage
const reviewedAtoZHandoff = 'https://atoz.amazon/en-us/jobs/search?q=' + encodeURIComponent(SEARCH_QUERY)
  + '#origurl=' + encodeURIComponent(SEARCH_PAGE_URL)

function openingHandoffCoverageHold(error) {
  const receipt = error?.nativeResponseReceipt
  if (error?.status !== 301 || error.accessChallenge || !receipt || receipt.status !== 301
    || receipt.url !== SEARCH_PAGE_URL || receipt.finalURL !== SEARCH_PAGE_URL || receipt.redirected !== false
    || receipt.bodyNotRead !== true || receipt.headers?.location !== reviewedAtoZHandoff) return null

  const jobs = attachInventoryEvidence([], {
    status: 'coverage-gap', surface: SEARCH_PAGE_URL, firstParty: true, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched: 1, reportedTotal: null, indiaFacetCount: null,
    verifiedAt: new Date().toISOString(), reason: 'amazon-pay-atoz-handoff-india-scope-unverified',
  })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    source: SOURCE, sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null,
    lifecycleCleanupAllowed: false, complete: false, nativeResponseReceipt: receipt, rawPages: [receipt],
  } })
  return jobs
}

const SEARCH_PAGE_SIGNAL_PATTERNS = [
  /<title>\s*Job search\s*\|\s*Amazon\.jobs\s*<\/title>/i,
  /property=["']og:url["'][^>]+content=["']https:\/\/www\.amazon\.jobs\/en\/search\?base_query=Amazon(?:%20|\+)Pay(?:&amp;|&)normalized_country_code%5B%5D=IND["']/i,
  /job_posting_search_request/i,
  /Amazon Pay/i,
  /normalizedCountryCode/i,
  /IND/i,
]

const AMAZON_PAY_SIGNAL_PATTERN = /\bamazon\s*pay\b|\bamazon-payments?\b/i

const encodeQueryValue = (value) => encodeURIComponent(String(value ?? ''))

const getAmazonPaySignalText = (record = {}) => [
  record.title,
  record.company_name,
  record.description_short,
  record.description,
  record.job_path,
  record.primary_search_label,
  record.team?.label,
  ...(Array.isArray(record.optional_search_labels) ? record.optional_search_labels : []),
].filter(Boolean).join(' ')

export const buildSearchPageUrl = () =>
  `${BASE_URL}/en/search?base_query=${encodeQueryValue(SEARCH_QUERY)}&normalized_country_code%5B%5D=${encodeQueryValue(SEARCH_COUNTRY_CODE)}`

export const buildSearchApiUrl = ({
  offset = 0,
  resultLimit = DEFAULT_PAGE_SIZE,
  sort = 'relevant',
} = {}) =>
  `${BASE_URL}/en/search.json?offset=${encodeQueryValue(Math.max(0, Number(offset) || 0))}&result_limit=${encodeQueryValue(Math.max(1, Number(resultLimit) || DEFAULT_PAGE_SIZE))}&sort=${encodeQueryValue(sort || 'relevant')}&base_query=${encodeQueryValue(SEARCH_QUERY)}&normalized_country_code%5B%5D=${encodeQueryValue(SEARCH_COUNTRY_CODE)}`

export const hasVerifiedSearchPageSignal = (html) => {
  const page = String(html ?? '')
  return SEARCH_PAGE_SIGNAL_PATTERNS.every((pattern) => pattern.test(page))
}

export const hasAmazonPaySignal = (record = {}) =>
  AMAZON_PAY_SIGNAL_PATTERN.test(getAmazonPaySignalText(record))

export const extractAmazonPayResults = (payload) => {
  const jobs = Array.isArray(payload?.jobs) ? payload.jobs : []
  const matchingRecords = jobs.filter(hasAmazonPaySignal)

  return extractSearchResults({
    ...payload,
    jobs: matchingRecords,
  }).map((job) => ({
    ...job,
    company: COMPANY,
  }))
}

export const createAmazonPayScraper = ({
  pageSize = Number.isInteger(config.pageSize) ? config.pageSize : DEFAULT_PAGE_SIZE,
  maxJobs = Number.isInteger(config.maxJobs) ? config.maxJobs : null,
  maxPages = Number.isInteger(config.maxPages) ? config.maxPages : Number.POSITIVE_INFINITY,
  now = () => new Date().toISOString(),
} = {}) => ({
  async run(options = {}) {
    const signal=options.signal;signal?.throwIfAborted()
    let reader
    try{
    const injectedPage=options.fetchPage;signal?.throwIfAborted()
    const injectedJson=options.fetchJson;signal?.throwIfAborted()
    const fetchImpl=options.fetchImpl;signal?.throwIfAborted()
    const requestIntervalMs=options.requestIntervalMs;signal?.throwIfAborted()
    if((injectedPage||injectedJson)&&fetchImpl)throw Error('Amazon Pay mixed public transport hooks')
    reader=injectedPage&&injectedJson?null:createConfiguredPublicRead({signal,fetchImpl,requestIntervalMs})
    const fetchPage=injectedPage??reader.readPage,fetchJson=injectedJson??(url=>reader.readPage(url,'json')),overrideNow=options.now
    signal?.throwIfAborted()
    let searchPage
    try {
      searchPage = await fetchPage(SEARCH_PAGE_URL)
    } catch (error) {
      signal?.throwIfAborted()
      const hold = !injectedPage && openingHandoffCoverageHold(error)
      if (hold) return hold
      throw error
    }
    signal?.throwIfAborted()

    if (Number(searchPage?.status) !== 200 || !hasVerifiedSearchPageSignal(searchPage?.html)) {
      throw new Error('Amazon Pay verified Amazon Jobs search page no longer matches the pinned public surface')
    }

    const jobs = []
    const seenJobIds = new Set()

    for (let page = 0; page < maxPages; page += 1) {
      const offset = page * pageSize
      const requestUrl = buildSearchApiUrl({ offset, resultLimit: pageSize })
      const payload = await fetchJson(requestUrl)
      signal?.throwIfAborted()
      const rawResults = Array.isArray(payload?.jobs) ? payload.jobs : []
      const listings = extractAmazonPayResults(payload)
      const summary = extractPaginationSummary(payload, { offset, resultLimit: pageSize })

      if (page === 0 && listings.length === 0) {
        throw new Error('Amazon Pay verified Amazon Jobs search JSON no longer exposes Amazon Pay search results')
      }

      for (const job of listings) {
        if (seenJobIds.has(job.jobId)) continue
        seenJobIds.add(job.jobId)

        jobs.push({
          ...job,
          source: SOURCE,
          companyCareerPage: SEARCH_PAGE_URL,
          companyDomain: PROVIDER_METADATA.companyDomain,
          atsPlatform: PROVIDER_METADATA.atsPlatform,
          link: job.applyUrl || job.sourceUrl,
          scrapedAt: (overrideNow || now)(),
        })

        if (maxJobs && jobs.length >= maxJobs) {
          signal?.throwIfAborted();return jobs
        }
      }

      if (!summary.hasNext || rawResults.length === 0) {
        break
      }
    }

    signal?.throwIfAborted();return jobs
    }catch(error){signal?.throwIfAborted();if(reader&&error instanceof Error&&Object.isExtensible(error))error.nativeCollectionEvidence={source:SOURCE,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,complete:false,rawPages:[...reader.packets,...(error.nativeResponseReceipt?[error.nativeResponseReceipt]:[])]};throw error}
  },
})

export const run = async (options = {}) => createAmazonPayScraper().run(options)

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
