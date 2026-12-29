import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'haveloc'
export const COMPANY = 'Haveloc'
export const HOMEPAGE_URL = 'https://haveloc.com/'
const CAMPUS_CLIENT_PATH = '/assets/index-C47nlyeU.js'
const CAMPUS_CLIENT_URL = new URL(CAMPUS_CLIENT_PATH, HOMEPAGE_URL).href
const STUDENT_PRODUCT_URL = new URL('/products/student', HOMEPAGE_URL).href
const CAMPUS_CLIENT_SHA256 = '60a97ad34b5b0e8569cccca9f768edc4c83e86f86aff3bbc740f13131ba39305'
const CAMPUS_TITLE = "Haveloc \u2014 India's best campus hiring platform"
const CAMPUS_DESCRIPTION = CAMPUS_TITLE + '. Built for placement cells, students, and recruiters.'
export const NO_PUBLIC_CAREERS_ROUTE_URLS = [
  'https://haveloc.com/careers',
  'https://haveloc.com/careers/',
  'https://haveloc.com/career',
  'https://haveloc.com/career/',
  'https://haveloc.com/jobs',
  'https://haveloc.com/jobs/',
  'https://haveloc.com/job',
  'https://haveloc.com/job/',
  'https://haveloc.com/join-us',
  'https://haveloc.com/join-us/',
]

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const CAREER_PATH_PATTERN = /(?:^|\/)(career|careers|job|jobs|opening|openings|vacancy|vacancies|join-us|joinus|work-with-us)(?:\/|$)/i

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&#39;|&apos;|&rsquo;/gi, "'")
  .replace(/&quot;/gi, '"')
  .replace(/&amp;/gi, '&')
  .replace(/\u00a0/g, ' ')
  .replace(/[^a-z0-9]+/gi, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase()

const toAbsoluteUrl = (value) => {
  try {
    return new URL(value, HOMEPAGE_URL)
  } catch {
    return null
  }
}

const isFirstPartyUrl = (url) => {
  const hostname = String(url?.hostname ?? '').toLowerCase()
  return hostname === 'haveloc.com' || hostname.endsWith('.haveloc.com')
}

const defaultFetchPage = async (url, { signal } = {}) => {
  const response = await boundedDeclaredPublicGet(url, {
    signal,
    overflowError: Error('Haveloc public page exceeds the byte boundary'),
    fetchImpl: (input, options) => fetch(input, { ...options, credentials: 'omit', headers: {
      'User-Agent': USER_AGENT, Accept: url === CAMPUS_CLIENT_URL
        ? 'application/javascript,text/javascript' : 'text/html,application/xhtml+xml',
    } }),
  })
  return {
    status: response.status,
    url: response.url,
    headers: new Headers(response.headers),
    html: new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(response.bodyBase64, 'base64')),
  }
}

async function requirePage(fetchPage, url, signal, { allowMissing = false } = {}) {
  signal?.throwIfAborted()
  const page = await fetchPage(url, { signal })
  signal?.throwIfAborted()
  const challenge = isHttpAccessChallenge(page)
  const acceptsStatus = page.status === 200 || allowMissing && page.status === 404
  if (!acceptsStatus || challenge) {
    const error = buildHttpError(page, url)
    if (page.status === 429) error.abortRetries = true
    throw error
  }
  if (page.url !== url) throw new Error('Haveloc verified public route changed authority')
  if (page.status === 200 && url !== CAMPUS_CLIENT_URL
    && /<title[^>]*>\s*(?:Just a moment|Access denied)|\/cdn-cgi\/challenge-platform/i.test(page.html)) {
    throw Object.assign(new Error('Haveloc public access challenge'), { status: page.status, abortRetries: true })
  }
  const mime = page.headers?.get?.('content-type')
  if (page.status === 200 && mime && !(url === CAMPUS_CLIENT_URL
    ? /^(?:text|application)\/(?:java|ecma)script\b/i : /^(?:text\/html|application\/xhtml\+xml)\b/i).test(mime)) {
    throw new Error('Haveloc verified public route changed content type')
  }
  return page
}

const hasCurrentCampusSurface = (html) => {
  if (!String(html ?? '').includes(CAMPUS_CLIENT_PATH)) return false
  const { titles, metas } = activeHead(html)
  if (titles.length !== 1 || titles[0] !== CAMPUS_TITLE) return false
  const descriptions = metas.filter(meta => meta.name === 'description')
  if (descriptions.length !== 1 || descriptions[0].content !== CAMPUS_DESCRIPTION) return false
  const document = readNativeDocument(html)
  const scripts = document.nodes(node => node.tag === 'script')
  const roots = document.nodes(node => node.attrs.id === 'root')
  return scripts.length === 1 && scripts[0].attrs.type === 'module' && scripts[0].attrs.src === CAMPUS_CLIENT_PATH
    && !scripts[0].raw.trim() && roots.length === 1 && roots[0].tag === 'div' && roots[0].children.length === 0
    && document.nodes(node => ['a', 'base', 'iframe'].includes(node.tag)).length === 0
}

const hasHistoricalHomepageSignal = (html) => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)
  const hasResumeProductLink = /href="https:\/\/(?:jobsurf|resume)\.haveloc\.com\/?"/i.test(rawHtml)

  const hasLegacyHomepageSignal = /<title[^>]*>\s*Haveloc \| Placement Automation Software\s*<\/title>/i.test(rawHtml)
    && /href="https:\/\/placements\.haveloc\.com"/i.test(rawHtml)
    && /href="https:\/\/insider\.haveloc\.com"/i.test(rawHtml)
    && hasResumeProductLink
    && /href="\/about\.html"/i.test(rawHtml)
    && /management@haveloc\.com/i.test(rawHtml)
    && normalized.includes('finally all your job postings students in one place')
    && normalized.includes('from crazy ideas to code the haveloc story')

  const hasCurrentAppShellSignal = /<title[^>]*>\s*Haveloc\s+—\s+Placement Operations Software\s*<\/title>/i.test(rawHtml)
    && /content="Haveloc\s+—\s+the placement system for campuses and recruiters\. From job posts to offer letters\."/i.test(rawHtml)
    && /<script[^>]+src="\/assets\/index-[^"]+\.js"/i.test(rawHtml)
    && /<div[^>]+id="root"[^>]*><\/div>/i.test(rawHtml)

  return hasLegacyHomepageSignal || hasCurrentAppShellSignal
}

export const hasOfficialHomepageSignal = html => hasHistoricalHomepageSignal(html) || hasCurrentCampusSurface(html)

export const hasFirstPartyCareerLikeLink = (html) => {
  for (const match of String(html ?? '').matchAll(/href=["']([^"']+)["']/gi)) {
    const absoluteUrl = toAbsoluteUrl(match[1])
    if (!absoluteUrl || !isFirstPartyUrl(absoluteUrl)) {
      continue
    }

    if (CAREER_PATH_PATTERN.test(absoluteUrl.pathname)) {
      return true
    }
  }

  return false
}

export const isMissingCareerRoute = (page) => Number(page?.status) === 404
  || (Number(page?.status) === 200 && hasHistoricalHomepageSignal(page?.html))

const employerCoverageGap = (surface, pagesFetched, reason) => attachInventoryEvidence([], {
  status: 'coverage-gap', surface, firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false,
  pagesFetched, reportedTotal: null, indiaFacetCount: null, verifiedAt: new Date().toISOString(), reason,
})

export const createHavelocScraper = () => ({
  async run({ fetchPage = defaultFetchPage, signal } = {}) {
    const homepage = await requirePage(fetchPage, HOMEPAGE_URL, signal)
    if (hasCurrentCampusSurface(homepage.html)) {
      const client = await requirePage(fetchPage, CAMPUS_CLIENT_URL, signal)
      if (createHash('sha256').update(client.html).digest('hex') !== CAMPUS_CLIENT_SHA256) {
        throw new Error('Haveloc verified campus client changed')
      }
      const product = await requirePage(fetchPage, STUDENT_PRODUCT_URL, signal)
      if (!hasCurrentCampusSurface(product.html)) throw new Error('Haveloc verified student product changed')
      return employerCoverageGap(STUDENT_PRODUCT_URL, 2,
        'Haveloc campus placement product does not enumerate Haveloc employer vacancies')
    }

    if (!hasHistoricalHomepageSignal(homepage.html)) {
      throw new Error('Haveloc verified official homepage no longer matches the known public surface')
    }

    if (hasFirstPartyCareerLikeLink(homepage.html)) {
      throw new Error('Haveloc homepage now exposes a first-party careers or jobs link')
    }

    for (const routeUrl of NO_PUBLIC_CAREERS_ROUTE_URLS) {
      const routePage = await requirePage(fetchPage, routeUrl, signal, { allowMissing: true })

      if (!isMissingCareerRoute(routePage)) {
        throw new Error(`Haveloc verified no-public-careers route changed: ${routePage.url || routeUrl}`)
      }
    }

    return employerCoverageGap(HOMEPAGE_URL, NO_PUBLIC_CAREERS_ROUTE_URLS.length + 1,
      'Reviewed Haveloc homepage and routes do not enumerate employer vacancies')
  },
})

export const run = async (options = {}) => createHavelocScraper().run(options)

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
