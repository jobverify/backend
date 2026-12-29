import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'

import { ESTEE_LAUDER_INDIA_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = ESTEE_LAUDER_INDIA_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const SEARCH_JOBS_URL = PROVIDER_METADATA.searchJobsPage
export const EMPTY_CAREERS_ROUTE_DEFINITIONS = [
  {
    label: 'brand jobs',
    url: PROVIDER_METADATA.brandJobsPage,
    expectedTitle: 'Brands',
  },
  {
    label: 'corporate jobs',
    url: PROVIDER_METADATA.corporateJobsPage,
    expectedTitle: 'Corporate',
  },
  {
    label: 'retail jobs',
    url: PROVIDER_METADATA.retailJobsPage,
    expectedTitle: 'Retail',
  },
  {
    label: 'technology jobs',
    url: PROVIDER_METADATA.technologyJobsPage,
    expectedTitle: 'Technology',
  },
]

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&#233;|&eacute;/gi, 'e')
  .replace(/&nbsp;/gi, ' ')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const hold = (message) => Object.assign(new Error(message), {
  abortRetries: true, failureKind: 'surface_drift_or_fail_closed',
  lifecycleCleanupAllowed: false, sourceScopeComplete: false,
})

const blockedStatuses = new Set([401, 403, 406, 407, 429, 451])

async function readPublisherPage(url, { fetchImpl, signal }) {
  const response = await boundedDeclaredPublicGet(url, {
    signal,
    overflowError: hold('Estee Lauder India careers response exceeded the public read bound'),
    fetchImpl: async (request, init) => {
      const current = await fetchImpl(request, {
        ...init, credentials: 'omit', headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
      })
      await requireNativeHttpResponse(current, request, { context: 'Estee Lauder India publisher', signal: init.signal, callerSignal: signal })
      return current
    },
  })
  if (!/^text\/html(?:;|$)/i.test(response.headers['content-type'] ?? '')) {
    throw hold('Estee Lauder India careers response MIME changed')
  }
  return { status: response.status, url: response.url, html: Buffer.from(response.bodyBase64, 'base64').toString('utf8') }
}

export const extractLocationConfig = (html = '') => {
  const rawHtml = String(html ?? '')
  const country = normalizeWhitespace(rawHtml.match(/<div id=["']JobCountry["']>([\s\S]*?)<\/div>/i)?.[1] || '')
  const city = normalizeWhitespace(rawHtml.match(/<div id=["']JobCity["']>([\s\S]*?)<\/div>/i)?.[1] || '')

  return {
    country: country || null,
    city: city || null,
  }
}

const hasExpectedTitle = (html = '', expectedTitle = '') => {
  const { titles } = activeHead(html)
  return titles.length === 1 && titles[0].startsWith(expectedTitle) && /Lauder Companies Inc\./i.test(titles[0])
}

const hasExactCanonical = (document, url) => {
  const targets = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return targets.length === 1 && targets[0].attrs.href === url
}

const hasDeclaredSearchControls = (document) => {
  const ids = new Set(document.nodes(node => node.attrs.id).map(node => node.attrs.id))
  return ['job-search', 'location-search', 'search-button'].every(id => ids.has(id))
    && document.nodes(node => (node.attrs.class ?? '').split(/\s+/).includes('search-with-eightfold')).length === 1
}

const hasEmptyJobsShell = (html = '') => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)
  const location = extractLocationConfig(rawHtml)

  return location.country === 'India'
    && Boolean(location.city)
    && /No jobs available\./i.test(normalized)
    && /Search all jobs:/i.test(normalized)
    && /id=["']job-search["']/i.test(rawHtml)
    && /id=["']location-search["']/i.test(rawHtml)
    && /id=["']search-button["']/i.test(rawHtml)
    && /search-with-eightfold/i.test(rawHtml)
    && /Latest Roles/i.test(normalized)
    && /See all/i.test(normalized)
}

export const hasPublicJobsSignal = (html = '') => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)

  return /href=["'][^"']*\/careers\/job\/[^"']+["']/i.test(rawHtml)
    || /href=["'][^"']*(apply|jobdetails|job-detail|view-job)[^"']*["']/i.test(rawHtml)
    || /\bApply now\b/i.test(normalized)
}

export const hasVerifiedCareersHubSignal = (html = '') => {
  const rawHtml = String(html ?? '')
  const document = readNativeDocument(rawHtml)
  const links = new Set(document.nodes(node => node.tag === 'a' && node.attrs.href && URL.canParse(node.attrs.href, CAREERS_URL))
    .map(node => new URL(node.attrs.href, CAREERS_URL).href))

  return hasExpectedTitle(rawHtml, 'Careers')
    && hasExactCanonical(document, CAREERS_URL)
    && /Browse open jobs by career area, brand or location\./i.test(rawHtml)
    && EMPTY_CAREERS_ROUTE_DEFINITIONS.every(route => links.has(route.url))
    && hasDeclaredSearchControls(document)
    && !hasPublicJobsSignal(rawHtml)
}

export const hasVerifiedEmptyCategoryPageSignal = (html = '', expectedTitle = '') =>
  hasExpectedTitle(html, expectedTitle)
  && hasEmptyJobsShell(html)
  && !hasPublicJobsSignal(html)

export const hasVerifiedMissingSearchRouteSignal = (html = '') => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)

  return hasExpectedTitle(rawHtml, 'Page Not Found')
    && /id=["']ip3-404-error["']/i.test(rawHtml)
    && /\bPage Not Found\b/i.test(normalized)
    && /\bPage not found\b/i.test(normalized)
}

export const createEsteeLauderIndiaScraper = () => ({
  async run({ fetchPage, fetchImpl = globalThis.fetch, signal } = {}) {
    const locations = []
    const load = async url => {
      signal?.throwIfAborted()
      const page = await (fetchPage ? fetchPage(url, { signal }) : readPublisherPage(url, { fetchImpl, signal }))
      signal?.throwIfAborted()
      if (blockedStatuses.has(page?.status) || page?.accessChallenge || activeHead(page?.html ?? '').titles.some(title =>
        /^(?:Access Denied|Just a moment|Forbidden|Verify you are human|Request Rejected)\b/i.test(title))) {
        throw Object.assign(hold('Estee Lauder India careers publisher reached an access boundary'), {
          status: page?.status, httpStatus: page?.status, accessChallenge: true, softFailure: true, upstreamOutage: true,
          failureKind: 'blocked_or_access_denied',
        })
      }
      if (page?.status !== 200 || page.url !== url || page.redirected === true) {
        throw hold('Estee Lauder India verified careers publisher response changed: ' + url)
      }
      return page.html
    }
    const home = await load(CAREERS_URL)
    if (!hasVerifiedCareersHubSignal(home)) {
      throw hold('Estee Lauder India verified official careers hub no longer matches the known first-party surface')
    }
    locations.push({ url: CAREERS_URL, ...extractLocationConfig(home) })

    for (const route of EMPTY_CAREERS_ROUTE_DEFINITIONS) {
      const html = await load(route.url)
      const document = readNativeDocument(html)
      if (!hasExpectedTitle(html, route.expectedTitle) || !hasExactCanonical(document, route.url)
        || !hasDeclaredSearchControls(document) || hasPublicJobsSignal(html)) {
        throw hold('Estee Lauder India declared careers category changed: ' + route.url)
      }
      locations.push({ url: route.url, ...extractLocationConfig(html) })
    }

    const jobs = attachInventoryEvidence([], {
      status: 'coverage-gap', surface: CAREERS_URL, firstParty: true, listingComplete: false,
      pagesFetched: locations.length, verifiedAt: new Date().toISOString(), reportedTotal: null, indiaFacetCount: null,
      lifecycleCleanupAllowed: false, reason: 'verified-elc-careers-publisher-without-qualified-india-vacancy-feed',
    })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
      source: SOURCE, officialBrand: OFFICIAL_BRAND_NAME, widgetLocations: locations, sourceScopeComplete: false,
      companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false,
    } })
    return jobs
  },
})

export const run = async (options = {}) => createEsteeLauderIndiaScraper().run(options)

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
