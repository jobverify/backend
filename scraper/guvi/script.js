import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createBoundedPublicCareerTransport } from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'guvi'
export const COMPANY = 'GUVI (An HCL Group Company)'
export const HOMEPAGE_URL = 'https://www.guvi.in/'
export const JOBS_URL = 'https://www.guvi.in/jobs/'

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'
const officialTitles = /^HCL GUVI \| (?:Learn to code in your native language|Learn Coding in Your Native Language Online)$/i

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&#39;|&apos;|&rsquo;/gi, "'")
  .replace(/&quot;/gi, '"')
  .replace(/&amp;/gi, '&')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

export const hasOfficialHomepageSignal = (html) => {
  const document = readNativeDocument(html, { sourceRanges: true })
  const heads = document.nodes(node => node.tag === 'head' && node.sourceNamespace === 'html')
  if (heads.length !== 1) return false
  const [head] = heads
  const titles = document.nodes(node => node.tag === 'title' && node.sourceNamespace === 'html', head)
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical', head)
  if (titles.length !== 1 || !officialTitles.test(titles[0].raw.trim())
    || canonical.length !== 1 || canonical[0].attrs.href !== HOMEPAGE_URL) return false
  const organizations = document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json'
    && !node.attrs.src, head).map(node => {
    try { return JSON.parse(node.raw) } catch { return null }
  }).filter(value => value?.['@type'] === 'Organization')
  const [organization] = organizations
  return organizations.length === 1 && organization['@context'] === 'https://schema.org'
    && organization.url === HOMEPAGE_URL && organization.name === 'HCL GUVI'
    && /^HCL GUVI is an IIT-M & IIM-A incubated Ed-tech company\b/i.test(organization.description ?? '')
  }

export const extractJobCards = (html) => {
  const rawHtml = String(html ?? '')
  const matches = rawHtml.matchAll(
    /<div[^>]+class="[^"]*tests-list2?\s+list[^"]*"[^>]*>([\s\S]*?)<\/div>/gi,
  )

  const cards = []
  for (const match of matches) {
    const anchors = Array.from(match[1].matchAll(/<a\b/gi))
    cards.push(...anchors)
  }

  return cards
}

export const hasOpenJobCards = (html) => extractJobCards(html).length > 0

export const hasVerifiedJobsShellSignal = (html) => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)

  return /<title[^>]*>\s*Jobs \| GUVI\s*<\/title>/i.test(rawHtml)
    && /<link[^>]+rel="canonical"[^>]+href="https:\/\/www\.guvi\.in\/jobs\/"/i.test(rawHtml)
    && /id="jobs-page"/i.test(rawHtml)
    && /id="jobs-current-tab"[\s\S]*?>Current<\/a>/i.test(rawHtml)
    && /id="jobs-closed-tab"[\s\S]*?>Closed<\/a>/i.test(rawHtml)
    && /placeholder="Search jobs"/i.test(rawHtml)
    && /Apply For Your Dream Job/i.test(normalized)
    && /Use Guvi Profile to showcase yourself to companies\./i.test(normalized)
    && /Stay tuned for job updates\./i.test(normalized)
  }

export const createGuviScraper = () => ({
  async run({ fetchPage, signal } = {}) {
    const fetchText = fetchPage && (async (url, options) => {
      const page = await fetchPage(url, options)
      if (page.status !== 200 || isHttpAccessChallenge(page)) {
        const error = buildHttpError(page, url)
        if (page.status === 429) error.abortRetries = true
        throw error
      }
      if (page.url !== url) throw new Error('GUVI verified public page changed authority')
      return page.html
    })
    const transport = createBoundedPublicCareerTransport({ source: 'GUVI', fetchText, signal,
      requestIntervalMs: fetchPage ? 0 : 1000,
      allowedURL: (url, method) => method === 'GET' && (url === HOMEPAGE_URL || url === JOBS_URL) })
    const headers = { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' }
    try {
      const homepage = await transport.fetchText(HOMEPAGE_URL, { headers })
      if (!hasOfficialHomepageSignal(homepage)) {
        throw new Error('GUVI verified official homepage no longer matches the known public surface')
      }

      const jobsPage = await transport.fetchText(JOBS_URL, { headers })
      if (!hasVerifiedJobsShellSignal(jobsPage)) {
        throw new Error('GUVI verified first-party jobs surface no longer matches the known marketplace shell')
      }
      if (hasOpenJobCards(jobsPage)) {
        throw new Error('GUVI jobs surface changed materially or now exposes public openings')
      }
      return attachInventoryEvidence([], {
        status: 'coverage-gap', surface: JOBS_URL, firstParty: true, listingComplete: false,
        lifecycleCleanupAllowed: false, pagesFetched: 1, reportedTotal: null, indiaFacetCount: null,
        verifiedAt: new Date().toISOString(), reason: 'GUVI candidate marketplace does not enumerate GUVI employer vacancies',
      })
    } finally {
      transport.close()
    }
  },
})

export const run = async (options = {}) => createGuviScraper().run(options)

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
