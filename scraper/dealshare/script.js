import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

import { DEAL_SHARE_CATALOG } from './catalog.js'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = DEAL_SHARE_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const ABOUT_HUB_URL = PROVIDER_METADATA.aboutHubUrl
export const CAREERS_SPA_URL = PROVIDER_METADATA.companyCareerPage
export const DIRECT_CAREERS_ROUTE_URL = PROVIDER_METADATA.directCareersRouteUrl

const HOMEPAGE_STREAMED_SHA256 = 'f6a5de8889250ecdad8ca00c71a33287342762a5cdeaea52d0317c49fee424de'
const ABOUT_SHELL_SHA256 = '231c67f8355d23f45924821d783623cdd68404823ab7f0ed723841423feab07e'
const ABOUT_CLIENT_URL = 'https://about.dealshare.in/assets/index-4b034da8.js'
const ABOUT_CLIENT_SHA256 = '299dc4688168897627d13300ca5bc02071424d2a7788374c95ec31d3d5a4a1b5'
const sha = value => createHash('sha256').update(value).digest('hex')

const decodeHtmlEntities = (value) => String(value ?? '')
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;|&#x27;/gi, "'")
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')

const normalizeWhitespace = (value) => decodeHtmlEntities(value)
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const defaultFetchPage = async (url, { signal, fetchImpl }) => {
  const reply = await boundedDeclaredPublicGet(url, {
    signal,
    timeoutMs: 15000,
    overflowError: Error('DealShare public response exceeds byte limit'),
    fetchImpl: (request, init) => fetchImpl(request, { ...init, credentials: 'omit', cache: 'no-store' }),
  })
  return { ...reply, html: new TextDecoder('utf8', { fatal: true, ignoreBOM: true }).decode(Buffer.from(reply.bodyBase64, 'base64')) }
}

export const extractSuspiciousJobLinks = (html = '') => {
  const matches = []

  for (const match of String(html ?? '').matchAll(/href=["']([^"']+)["']/gi)) {
    const href = decodeHtmlEntities(match[1])

    if (
      /(jobs\.lever\.co|boards\.greenhouse\.io|job-boards\.greenhouse\.io|ashbyhq\.com|myworkdayjobs|workdayjobs|smartrecruiters|jobvite|darwinbox|successfactors|oraclecloud|icims|taleo|recruitee|wellfound|jobsoid|peoplestrong)/i.test(href)
      || /\/jobs(?:\/|$)|\/job(?:\/|$)|\/openings(?:\/|$)|\/apply(?:\/|$)/i.test(href)
    ) {
      matches.push(href)
    }
  }

  return [...new Set(matches)]
}

const hasPublicJobTextSignal = (html = '') => {
  const normalized = normalizeWhitespace(html).toLowerCase()
  return normalized.includes('current openings')
    || normalized.includes('job openings')
    || normalized.includes('open positions')
    || normalized.includes('apply now')
    || normalized.includes('job description')
}

export const hasHomepageSignal = (html = '') => {
  const page = String(html ?? '')
  const normalized = normalizeWhitespace(page)

  return /<title>\s*Dealshare\s*<\/title>/i.test(page)
    && normalized.includes('Visit Our Store')
    && normalized.includes('About Us')
    && normalized.includes('Careers')
    && normalized.includes('support@dealshare.in')
    && normalized.includes('We Deliver To')
    && page.includes('https://about.dealshare.in/')
}

const hasHomepageAuthority = html => {
  if (!hasHomepageSignal(html)) return false
  // The reviewed response moves its footer from S:0 to B:0 through React's streamed completion.
  if (sha(html) === HOMEPAGE_STREAMED_SHA256) return true
  const document = readVisibleNativeDocument(html)
  const hubLinks = document.nodes(node => node.tag === 'a' && node.attrs.href === ABOUT_HUB_URL).map(node => document.text(node))
  return hubLinks.includes('About Us') && hubLinks.includes('Careers')
}

export const hasAccessDeniedDirectRouteSignal = ({ status, html } = {}) => {
  const normalized = normalizeWhitespace(html)

  return Number(status) === 403
    && normalized.includes('AccessDenied')
    && normalized.includes('Access Denied')
}

export const hasAboutHubSignal = (html = '') => {
  const normalized = normalizeWhitespace(html)

  return normalized.includes('About')
    && normalized.includes('Careers')
    && normalized.includes('Media')
    && normalized.includes('Contact')
    && normalized.includes('Watch Our Story')
    && normalized.includes('Crafting extraordinarily simple tech solutions')
    && normalized.includes('Our Impact in numbers')
    && normalized.includes('Build. Innovate. Create Value.')
}

export const hasCareersSpaNoJobsSignal = (html = '') => {
  const normalized = normalizeWhitespace(html)

  return normalized.includes('Building everyday savings for India')
    && normalized.includes('Haq Se Bachao')
    && normalized.includes('Why DealShare')
    && normalized.includes('Our Culture')
    && normalized.includes('Flat Hierarchy')
    && normalized.includes('Growth & Innovation')
    && normalized.includes('Financial Benefits')
    && normalized.includes('Fast Paced')
    && normalized.includes('Testimonials')
    && normalized.includes('Contact')
    && normalized.includes('support@dealshare.in')
    && !hasPublicJobTextSignal(html)
    && extractSuspiciousJobLinks(html).length === 0
}

export const hasAboutHubShellSignal = (html = '') => {
  const page = String(html ?? '')

  return /<title>\s*DealShare\s*<\/title>/i.test(page)
    && /<div id="root"><\/div>/i.test(page)
    && /<script[^>]+src="\/assets\/index-[^"]+\.js"/i.test(page)
    && /<link[^>]+href="\/assets\/index-[^"]+\.css"/i.test(page)
}

const extractJavascriptAssetUrls = (html = '', baseUrl = ABOUT_HUB_URL) => [...String(html ?? '').matchAll(
  /<script[^>]+src="([^"]+\.js)"[^>]*><\/script>/gi,
)]
  .map((match) => new URL(match[1], baseUrl).toString())

export const createDealShareScraper = () => ({
  async run({ fetchPage = defaultFetchPage, fetchImpl = globalThis.fetch, signal, now = () => new Date().toISOString() } = {}) {
    let pagesFetched = 0
    const read = async url => {
      signal?.throwIfAborted()
      const page = await fetchPage(url, { signal, fetchImpl })
      signal?.throwIfAborted()
      pagesFetched++
      const headers = new Headers(page?.headers)
      if ([401, 403, 429].includes(page?.status) || headers.get('cf-mitigated') === 'challenge') {
        throw Object.assign(new Error('DealShare public access restricted'), {
          status: page.status, failureKind: 'public_access_denied', abortRetries: true,
        })
      }
      if (page?.status !== 200 || page.url !== url || typeof page.html !== 'string') {
        throw new Error('DealShare exact public response is unavailable: ' + url)
      }
      return page.html
    }

    for (const phase of ['opening', 'closing']) {
      const homepage = await read(HOMEPAGE_URL)
      if (!hasHomepageAuthority(homepage)) {
        throw new Error('DealShare ' + phase + ' homepage recruiting authority changed')
      }

      const about = await read(ABOUT_HUB_URL)
      if (sha(about) !== ABOUT_SHELL_SHA256 || !hasAboutHubShellSignal(about)
        || JSON.stringify(extractJavascriptAssetUrls(about)) !== JSON.stringify([ABOUT_CLIENT_URL])) {
        throw new Error('DealShare ' + phase + ' public About hub changed')
      }

      const client = await read(ABOUT_CLIENT_URL)
      if (sha(client) !== ABOUT_CLIENT_SHA256 || !hasAboutHubSignal(client)
        || !client.includes('to:"/careers"') || !client.includes('CAREERS:{path:"/careers",')) {
        throw new Error('DealShare ' + phase + ' reviewed public About client changed')
      }
    }

    const jobs = attachInventoryEvidence([], {
      status: 'coverage-gap', surface: ABOUT_HUB_URL, firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false,
      pagesFetched, reportedTotal: null, indiaFacetCount: null, verifiedAt: now(),
      reason: 'public-about-hub-declares-careers-navigation-with-unknown-vacancy-inventory',
    })
    const observation = { source: SOURCE, recordKind: 'hiring-signals', observedRecordCount: 0, observedVacancyCount: 0,
      sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null }
    attachSourceObservationEvidence(jobs, observation)
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: { ...observation,
      officialPublisherUrl: HOMEPAGE_URL, publicHubUrl: ABOUT_HUB_URL, declaredCareersRoute: CAREERS_SPA_URL,
      publicClientUrl: ABOUT_CLIENT_URL, careersRouteVisited: false, closingMatches: true, lifecycleCleanupAllowed: false,
    } })
    return jobs
  },
})

export const run = async (options = {}) => createDealShareScraper().run(options)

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
