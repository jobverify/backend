import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import RM_EDUCATION_SOLUTIONS_CATALOG from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

export const PROVIDER_METADATA = RM_EDUCATION_SOLUTIONS_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const INDIA_PAGE_URL = 'https://www.rm.com/about/our-locations/india'
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const LOCATIONS_URL = PROVIDER_METADATA.locationsIndexUrl
export const INDIA_COUNTRY_URL = PROVIDER_METADATA.indiaCountryJobsUrl
const CAREERS_HOME_URL = 'https://careers.rm.com/careers-home'

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/\u00a0/g, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ')
  .trim() || null

const defaultFetchText = (url, { signal, fetchImpl } = {}) => fetchTextWithRetry(url, {
  signal,
  fetchImpl,
  credentials: 'omit',
  redirect: 'manual',
  includeResponseMetadata: true,
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  },
  label: SOURCE,
  timeoutMs: 20000,
})

export const hasOfficialIndiaSignal = (html = '') => {
  const page = normalizeWhitespace(html) || ''

  return /Life\s*(?:@|at)\s*RM India/i.test(page)
    && (
      /join RM India/i.test(page)
      || /When you join RM India/i.test(page)
      || /Come to Trivandrum/i.test(page)
    )
}

export const hasVerifiedJobsShell = (html = '') => {
  const page = normalizeWhitespace(html) || ''
  return /See jobs by:/i.test(page)
    && /\bCategories\b/i.test(page)
    && /\bLocations\b/i.test(page)
}

const hasLocationsIndexSignal = (html = '') => {
  const page = normalizeWhitespace(html) || ''
  return page.includes('By City')
    && page.includes('By State / Province')
    && page.includes('By Country')
    && /\/jobs\/locations\/country\/India/i.test(String(html ?? ''))
}

const hasCountryRouteJobLinks = (html = '') => /\/jobs\/\d+\?lang=/i.test(String(html ?? ''))

const currentCorporateDeclaration = html => {
  const { titles } = activeHead(html)
  const document = readNativeDocument(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const declared = document.nodes(node => node.tag === 'a' && node.attrs.href === CAREERS_HOME_URL
    && /^Careers(?: \(External link\))?$/.test(document.text(node)))
  return titles.length === 1 && titles[0] === 'RM India' && canonicals.length === 1
    && canonicals[0].attrs.href === INDIA_PAGE_URL && !document.nodes(node => node.tag === 'base').length && declared.length > 0
}

export const createRmEducationSolutionsScraper = () => ({
  async run({ fetchText, fetchImpl, signal, now } = {}) {
    const publicResponses = []
    let declaredCareersUrl = null
    const read = async url => {
      signal?.throwIfAborted()
      try {
        const page = await (fetchText ? fetchText(url, { signal }) : defaultFetchText(url, { signal, fetchImpl }))
        signal?.throwIfAborted()
        if (typeof page === 'string') return page
        if (page?.status !== 200 || page?.url !== url || typeof page.html !== 'string') {
          throw new Error('RM Education Solutions exact public response authority changed')
        }
        publicResponses.push({ requestedUrl: url, finalUrl: page.url, status: page.status })
        return page.html
      } catch (error) {
        signal?.throwIfAborted()
        const code = error?.code ?? error?.cause?.code
        if (code !== 'UND_ERR_CONNECT_TIMEOUT') throw error
        throw Object.assign(new Error('RM Education Solutions exact public request connection timed out', { cause: error }), {
          code,
          transportCode: code,
          requestedUrl: url,
          softFailure: true,
          upstreamOutage: true,
          abortRetries: error.abortRetries === true,
          failureKind: 'network_or_timeout',
          sourceScopeComplete: false,
          lifecycleCleanupAllowed: false,
          sourceAudit: {
            source: SOURCE,
            publicResponses,
            declaredCareersUrl,
            transportFailure: { requestedUrl: url, code },
            companyIndiaTotal: null,
            companyGlobalTotal: null,
            sourceScopeComplete: false,
            lifecycleCleanupAllowed: false,
          },
        })
      }
    }

    const indiaHtml = await read(INDIA_PAGE_URL)
    const currentPublisher = publicResponses.length > 0 && currentCorporateDeclaration(indiaHtml)
    if (!hasOfficialIndiaSignal(indiaHtml) || publicResponses.length > 0 && !currentPublisher) {
      throw new Error('RM Education Solutions verified RM India page no longer matches the expected first-party India surface')
    }
    if (currentPublisher) declaredCareersUrl = CAREERS_HOME_URL

    const careersHtml = await read(CAREERS_URL)
    if (!hasVerifiedJobsShell(careersHtml)) {
      throw new Error('RM Education Solutions verified RM careers shell no longer matches the known public Jibe shell')
    }

    const locationsHtml = await read(LOCATIONS_URL)
    if (!hasLocationsIndexSignal(locationsHtml)) {
      throw new Error('RM Education Solutions verified RM locations index no longer exposes the expected India navigation')
    }

    const indiaCountryHtml = await read(INDIA_COUNTRY_URL)
    if (hasCountryRouteJobLinks(indiaCountryHtml)) {
      throw new Error('RM Education Solutions public jobs surface appeared on the India country route and needs reassessment before scraping')
    }

    if (!hasVerifiedJobsShell(indiaCountryHtml)) {
      throw new Error('RM Education Solutions verified empty India country shell no longer matches the fail-closed contract')
    }

    const observedAt = typeof now === 'function' ? now() : now
    signal?.throwIfAborted()
    return attachInventoryEvidence([], {
      status: 'coverage-gap', surface: INDIA_COUNTRY_URL, firstParty: publicResponses.length === 4,
      listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 4, reportedTotal: null,
      indiaFacetCount: null, verifiedAt: observedAt ?? new Date().toISOString(),
      reason: 'The public RM India careers shell exposes no enumerable employer-owned inventory.',
    })
  },
})

export const run = async (options = {}) => createRmEducationSolutionsScraper(options).run(options)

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
