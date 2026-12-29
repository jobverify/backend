import path from 'path'
import { fileURLToPath } from 'url'

import { loadConfig } from '../../scraper-support/utils/loadConfig.js'
import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createBoundedPublicCareerTransport } from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const config = loadConfig(currentDir)

export const CAREER_PAGE_URL = 'https://iprtechnologies.com/'
export const PAGES_API_URL = 'https://iprtechnologies.com/wp-json/wp/v2/pages?per_page=100'

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36'
const CAREER_SLUG_PATTERN = /\b(career|careers|job|jobs|opening|openings|join-us)\b/i

const normalizeWhitespace = (value) => {
  if (value == null) return null

  const normalized = String(value)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const defaultFetchText = (url, { fetchImpl, signal } = {}) => fetchTextWithRetry(url, {
  fetchImpl,
  signal,
  headers: {
    'User-Agent': USER_AGENT,
    Accept: url === PAGES_API_URL
      ? 'application/json,text/plain;q=0.9,*/*;q=0.8'
      : 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  },
  label: 'iprtechnologies',
  timeoutMs: 15000,
})

const parsePublishedPages = (payload) => {
  try {
    const parsed = JSON.parse(String(payload ?? ''))
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export const hasOfficialSiteSignal = (html) => /<title>\s*IPR Technologies Pvt Ltd\s*<\/title>/i.test(
  String(html ?? ''),
)

export const extractPublishedPageSlugs = (pages) => pages
  .map((page) => normalizeWhitespace(page?.slug)?.toLowerCase())
  .filter(Boolean)

export const hasPublicCareersPage = (pages) => extractPublishedPageSlugs(pages)
  .some((slug) => CAREER_SLUG_PATTERN.test(slug))

export const extractOpenings = () => []

const currentClientUrl = html => {
  const document = readNativeDocument(html)
  if (!activeHead(html).titles.includes('IPR Technologies')
    || document.nodes(node => node.tag === 'div' && node.attrs.id === 'root' && !node.inert).length !== 1) return null
  const entries = document.nodes(node => node.tag === 'script' && !node.inert
    && /^\/static\/js\/main\.[a-f0-9]{8}\.js$/i.test(node.attrs.src ?? ''))
  return entries.length === 1 ? new URL(entries[0].attrs.src, CAREER_PAGE_URL).href : null
}

const hasReviewedCorporateRoutes = program => {
  const paths = new Set(Array.from(program.matchAll(/(?:\bpath|"path")\s*:\s*["'](\/[a-z0-9_/:*-]*)["']/gi), match => match[1]))
  const reviewed = ['/', '/projects', '/products', '/services', '/privacy-policy', '/team']
  return program.includes('IPR Technologies Pvt. Ltd') && paths.size === reviewed.length && reviewed.every(route => paths.has(route))
    && !/\b(?:careers?|Current Openings|Job Openings|Join Our Team)\b/i.test(program)
}

export const createIPRTechnologiesScraper = ({
  maxJobs = Number.isInteger(config.maxJobs) ? config.maxJobs : null,
} = {}) => ({
  async run({ fetchText, fetchImpl, signal, now = () => new Date().toISOString() } = {}) {
    let declaredClient = null
    const transport = createBoundedPublicCareerTransport({
      source: 'iprtechnologies', fetchImpl, signal,
      allowedURL: (url, method) => method === 'GET' && [CAREER_PAGE_URL, declaredClient].includes(url),
    })
    try {
      const homepageHtml = fetchText ? await fetchText(CAREER_PAGE_URL) : await transport.fetchText(CAREER_PAGE_URL)
      declaredClient = currentClientUrl(homepageHtml)
      if (declaredClient) {
        const program = fetchText ? await fetchText(declaredClient) : await transport.fetchScript(declaredClient)
        if (!hasReviewedCorporateRoutes(program)) throw Error('IPR Technologies current corporate navigation requires verification')
        return attachInventoryEvidence([], {
          status: 'coverage-gap', surface: CAREER_PAGE_URL, firstParty: true, listingComplete: false,
          lifecycleCleanupAllowed: false, pagesFetched: 2, reportedTotal: null, indiaFacetCount: null,
          verifiedAt: now(), reason: 'iprtechnologies-current-corporate-client-scope',
        })
      }
      if (!hasOfficialSiteSignal(homepageHtml)) return []

      const pagesPayload = fetchText ? await fetchText(PAGES_API_URL) : await defaultFetchText(PAGES_API_URL, { fetchImpl, signal })
      const pages = parsePublishedPages(pagesPayload)
      if (hasPublicCareersPage(pages)) {
        throw new Error('IPR Technologies site now exposes a public careers page; scraper needs an update')
      }
      const jobs = extractOpenings(homepageHtml, pages)
      return maxJobs ? jobs.slice(0, maxJobs) : jobs
    } finally {
      transport.close()
    }
  },
})

export const run = async (options) => createIPRTechnologiesScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  console.log(`Running IPR Technologies scraper standalone (${isDryRun ? 'dry-run' : 'live'})...`)
  const jobs = await run()
  console.log(`\nTotal India jobs scraped: ${jobs.length}`)

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
    console.log(`Dry run - wrote ${jobs.length} jobs to jobs.json`)
  } else {
    const result = await saveToDB(jobs, 'iprtechnologies', { replaceExisting: false })
    console.log('DB result:', result)
    process.exit(0)
  }
}
