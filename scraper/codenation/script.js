import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'codenation'
export const COMPANY = 'Code Nation'
export const VERIFIED_ON = '2026-07-14'
export const VERIFIED_SURFACE_SUMMARY =
  'No trustworthy public jobs surface was discoverable on July 14, 2026; the verified first-party Code Nation homepage was a NationBuilder marketing site, the sitemap exposed no jobs URLs, and the /careers and /jobs routes returned stable 404 shells.'
export const HOMEPAGE_URL = 'https://www.codenation.com/'
export const SITEMAP_URL = 'https://www.codenation.com/sitemap.xml'
const CURRENT_HOMEPAGE_TITLE = 'Code Nation | NationBuilder Agency for Progressive Campaigns'
const PUBLISHER_ORIGIN = new URL(HOMEPAGE_URL).origin
const HIRING_PATH = /(?:^|[/_-])(?:careers?|jobs?|openings?|vacancies|join[-_]us|work[-_]with[-_]us)(?:[/_.-]|$)/i
export const CAREERS_URLS = [
  'https://www.codenation.com/careers',
  'https://www.codenation.com/jobs',
]

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const HOMEPAGE_REQUIRED_SIGNALS = [
  'technology for changemakers',
  'get expert advice',
  'newsletter',
]

const PUBLIC_JOBS_SIGNAL_PATTERNS = [
  /"@type"\s*:\s*"JobPosting"/i,
  /\bcurrent openings\b/i,
  /\bopen positions\b/i,
  /\bjob openings\b/i,
  /\bsearch jobs\b/i,
  /\bview openings\b/i,
  /\bcareer opportunities\b/i,
  /\bjoin our team\b/i,
  /\bwork with us\b/i,
  /\bapply now\b/i,
  /\bjob description\b/i,
  /boards\.greenhouse\.io/i,
  /job-boards\.greenhouse\.io/i,
  /jobs\.lever\.co/i,
  /ashbyhq\.com/i,
  /myworkdayjobs/i,
  /workdayjobs/i,
  /smartrecruiters/i,
  /jobvite/i,
  /successfactors/i,
  /oraclecloud/i,
  /darwinbox/i,
  /icims/i,
  /taleo/i,
]

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&#39;|&apos;|&rsquo;|&lsquo;/gi, "'")
  .replace(/&quot;/gi, '"')
  .replace(/&amp;/gi, '&')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const normalizeText = (value) => normalizeWhitespace(value).toLowerCase()

const defaultFetchPage = async (url, { signal } = {}) => {
  const response = await boundedDeclaredPublicGet(url, {
    signal,
    overflowError: Error('Code Nation public page exceeds the byte boundary'),
    fetchImpl: (input, options) => fetch(input, { ...options, credentials: 'omit', headers: {
      'User-Agent': USER_AGENT, Accept: url === SITEMAP_URL
        ? 'application/xml,text/xml' : 'text/html,application/xhtml+xml',
    } }),
  })
  return {
    status: response.status,
    url: response.url,
    headers: new Headers(response.headers),
    location: response.headers.location ?? '',
    html: new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(response.bodyBase64, 'base64')),
  }
}

async function requirePage(fetchPage, url, signal, { allowMissing = false } = {}) {
  signal?.throwIfAborted()
  const page = await fetchPage(url, { signal })
  signal?.throwIfAborted()
  const acceptsStatus = page.status === 200 || allowMissing && page.status === 404
  if (!acceptsStatus || isHttpAccessChallenge(page)) {
    const error = buildHttpError(page, url)
    if (page.status === 429) error.abortRetries = true
    throw error
  }
  if (page.url !== url) throw new Error('Code Nation verified public route changed authority')
  if (page.status === 200 && /<title[^>]*>\s*(?:Just a moment|Access denied)|\bcf-chl-opt\b/i.test(page.html)) {
    throw Object.assign(new Error('Code Nation public access challenge'), { status: page.status, abortRetries: true })
  }
  return page
}

const hasPublisherSignals = (html) => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeText(rawHtml)

  return HOMEPAGE_REQUIRED_SIGNALS.every((signal) => normalized.includes(signal))
    && /codenation\.nationbuilder\.com/i.test(rawHtml)
}

const hasHistoricalHomepageTitle = html => /<title>\s*Code Nation - the award winning digital agency for progressive causes and organisations\s*<\/title>/i.test(html)

function readCurrentPublisherHome(html) {
  const { titles, metas } = activeHead(html)
  if (titles.length !== 1 || titles[0] !== CURRENT_HOMEPAGE_TITLE) return null
  const publishedNames = metas.filter(meta => meta.property === 'og:site_name')
  const publishedUrls = metas.filter(meta => meta.property === 'og:url')
  if (publishedNames.length !== 1 || publishedNames[0].content !== COMPANY
    || publishedUrls.length !== 1 || publishedUrls[0].content !== HOMEPAGE_URL) return null
  const document = readNativeDocument(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return canonicals.length === 1 && canonicals[0].attrs.href === HOMEPAGE_URL ? document : null
}

export const hasOfficialHomepageSignal = html => hasPublisherSignals(html)
  && (hasHistoricalHomepageTitle(html) || Boolean(readCurrentPublisherHome(html)))

export const hasPublicJobsSignal = (html) =>
  PUBLIC_JOBS_SIGNAL_PATTERNS.some((pattern) => pattern.test(String(html ?? '')))

export const hasVerifiedSitemapSignal = (xml) => {
  const rawXml = String(xml ?? '')
  const normalized = normalizeText(rawXml)

  return /<urlset\b/i.test(rawXml)
    && normalized.includes('https://www.codenation.com/')
    && !hasPublicJobsSignal(rawXml)
    && !/\bhttps:\/\/www\.codenation\.com\/(careers|jobs)\b/i.test(rawXml)
}

const isPublisherHiringPath = url => url.origin === PUBLISHER_ORIGIN && HIRING_PATH.test(url.pathname)

function listsPublisherMarketingPages(xml) {
  if (!hasVerifiedSitemapSignal(xml)) return false
  const document = readNativeDocument(xml)
  const locations = document.nodes(node => node.tag === 'loc').map(node => document.text(node))
  return [HOMEPAGE_URL, HOMEPAGE_URL + 'about_us', HOMEPAGE_URL + 'contact'].every(url => locations.includes(url))
    && locations.every(href => {
      if (!URL.canParse(href)) return false
      const url = new URL(href)
      return url.origin === PUBLISHER_ORIGIN && !url.username && !url.password && !isPublisherHiringPath(url)
    })
}

export const isVerifiedMissingCareersRoute = (status, html) => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeText(rawHtml)

  return status === 404
    && /404\.png/i.test(rawHtml)
    && normalized.includes('code nation')
    && normalized.includes('need expert support for your next campaign')
    && normalized.includes('get expert advice')
}

const employerCoverageGap = pagesFetched => attachInventoryEvidence([], {
  status: 'coverage-gap', surface: HOMEPAGE_URL, firstParty: true, listingComplete: false,
  lifecycleCleanupAllowed: false, pagesFetched, reportedTotal: null, indiaFacetCount: null,
  verifiedAt: new Date().toISOString(), reason: 'Code Nation publisher pages do not enumerate employer vacancies',
})

export const createCodenationScraper = () => ({
  async run({ fetchPage = defaultFetchPage, signal } = {}) {
    const homepage = await requirePage(fetchPage, HOMEPAGE_URL, signal)
    const currentPublisher = readCurrentPublisherHome(homepage.html)

    if (!hasPublisherSignals(homepage.html) || (!currentPublisher && !hasHistoricalHomepageTitle(homepage.html))) {
      throw new Error('Code Nation verified official homepage no longer matches the trusted first-party surface')
    }

    const hiringLinks = currentPublisher?.nodes(node => node.tag === 'a' && node.attrs.href
      && URL.canParse(node.attrs.href, HOMEPAGE_URL) && isPublisherHiringPath(new URL(node.attrs.href, HOMEPAGE_URL)))
    if (hasPublicJobsSignal(homepage.html) || hiringLinks?.length) {
      throw new Error('Code Nation homepage now appears to expose a public jobs surface')
    }

    const sitemap = await requirePage(fetchPage, SITEMAP_URL, signal)

    const verifiedSitemap = currentPublisher ? listsPublisherMarketingPages(sitemap.html) : hasVerifiedSitemapSignal(sitemap.html)
    if (!verifiedSitemap) {
      throw new Error('Code Nation verified sitemap no longer matches the trusted no-public-jobs surface')
    }
    if (currentPublisher) return employerCoverageGap(2)

    for (const careersUrl of CAREERS_URLS) {
      const careersPage = await requirePage(fetchPage, careersUrl, signal, { allowMissing: true })

      if (hasPublicJobsSignal(careersPage.html) || hasPublicJobsSignal(careersPage.location)) {
        throw new Error(`Code Nation careers route ${careersUrl} now appears to expose a public jobs surface`)
      }

      if (!isVerifiedMissingCareersRoute(careersPage.status, careersPage.html)) {
        throw new Error(`Code Nation verified missing careers route changed materially: ${careersUrl}`)
      }
    }

    return employerCoverageGap(CAREERS_URLS.length + 2)
  },
})

export const run = async (options = {}) => createCodenationScraper().run(options)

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
