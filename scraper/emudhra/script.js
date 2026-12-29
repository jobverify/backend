import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'

import { EMUDHRA_CATALOG } from './catalog.js'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, activeIframeSources, activeRecruitmentNavigationDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const currentCareers = JSON.parse(readFileSync(new URL('./currentCareers20261116.json', import.meta.url), 'utf8'))
const isReviewedCurrentCareers = (page, contract) => page?.status === 200 && page.url === contract.url
  && typeof page.html === 'string' && Buffer.byteLength(page.html) === contract.bytes
  && createHash('sha256').update(page.html).digest('hex') === contract.sha256

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = EMUDHRA_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const CAREER_PAGE_URL = PROVIDER_METADATA.careerPageUrl
export const EMPLOYEE_ENGAGEMENT_URL = PROVIDER_METADATA.employeeEngagementUrl
export const GLOBAL_CAREER_PAGE_URL = PROVIDER_METADATA.globalCareerPageUrl
export const PUBLISHED_OPENINGS_URL = PROVIDER_METADATA.publishedOpeningsUrl
export const CHECKED_BROKEN_OPENINGS_URLS = [...PROVIDER_METADATA.checkedBrokenOpeningsUrls]
export const SITEMAP_URL = PROVIDER_METADATA.sitemapUrl

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const ACCESS_STOP_STATUSES = new Set([401, 403, 429, 451])
const ACCESS_CHALLENGE_TITLE = /^(?:Just a moment|Access denied|Attention required|Verify you are human)\b/i
const ACCESS_REDIRECT = /\/(?:authwall|checkpoint|login|signin|sso)(?:[/?#]|$)/i
const RECRUITMENT_DESTINATION = /(?:^|\/)(?:careers?|jobs?|hiring|recruit(?:ment|ing)|vacanc(?:y|ies)|open-positions|apply)(?:[/?#_.-]|$)|^mailto:(?:careers|jobs|recruitment)@/i
const RECRUITMENT_LABEL = /\b(?:careers?|jobs?|hiring|recruit(?:ment|ing)|vacanc(?:y|ies)|(?:job|current|open|all)\s+(?:postings|positions|openings)|join\s+(?:us|our\s+team)|work\s+with\s+us|apply(?:\s+(?:now|here)|$))\b/i
const RECRUITMENT_HEADING = /^(?:(?:career opportunities|(?:job|current|open|available)\s+(?:postings|positions|openings|vacancies)|(?:we're|we are) hiring)\b|(?:careers|jobs|openings|vacancies)(?:\s*[:–—-]|$))/i

const PUBLIC_JOBS_SIGNAL_PATTERNS = [
  /"@type"\s*:\s*"JobPosting"/i,
  /\bjobposting\b/i,
  /\bsearch jobs\b/i,
  /\bjob description\b/i,
  /boards\.greenhouse\.io/i,
  /job-boards\.greenhouse\.io/i,
  /jobs\.lever\.co/i,
  /ashbyhq\.com/i,
  /smartrecruiters/i,
  /jobvite/i,
  /myworkdayjobs/i,
  /workdayjobs/i,
  /darwinbox/i,
  /icims/i,
  /successfactors/i,
  /oraclecloud/i,
]

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const extractTitle = (html = '') => {
  const match = String(html ?? '').match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  return normalizeWhitespace(match?.[1]) || null
}

const describeError = (error) => {
  const visited = new Set()
  const parts = []
  let current = error

  while (current && !visited.has(current)) {
    visited.add(current)

    if (current?.code) {
      parts.push(String(current.code))
    }

    if (current?.message) {
      parts.push(String(current.message))
    } else if (typeof current === 'string') {
      parts.push(current)
    }

    current = current?.cause
  }

  return parts.join(' | ')
}

const matchesCareersTitle = (title, market) =>
  new RegExp(`^Careers at eMudhra [\\u2013-] Join Our Innovative Team - ${market}$`, 'i').test(String(title ?? ''))

const defaultFetchPage = async (url, { fetchImpl = globalThis.fetch, signal } = {}) => {
  const response = await boundedDeclaredPublicGet(url, {
    signal,
    overflowError: Error('eMudhra public response exceeds its body budget'),
    fetchImpl: (destination, init) => fetchImpl(destination, {
      ...init, credentials: 'omit', cache: 'no-store', headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    }),
  })
  return {
    status: response.status,
    url: response.url,
    headers: response.headers,
    html: Buffer.from(response.bodyBase64, 'base64').toString('utf8'),
  }
}

export const hasPublicJobsSignal = (html = '') =>
  PUBLIC_JOBS_SIGNAL_PATTERNS.some((pattern) => pattern.test(String(html ?? '')))

export const hasHomepageSignal = (html = '') => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)

  return extractTitle(rawHtml) === 'eMudhra | Digital Signature & PKI Services in India'
    && normalized.includes('Your Digital Trust and Cybersecurity, Powered by eMudhra')
    && (
      normalized.includes('Sign, Secure, Succeed.')
      || normalized.includes('Sign smarter. Approve faster. Go fully paperless with ease.')
    )
}

const resolvesTo = (href, from, destination) => typeof href === 'string'
  && URL.canParse(href, from) && new URL(href, from).href === destination

const hasAccessBoundary = page => ACCESS_STOP_STATUSES.has(Number(page?.status))
  || page?.headers?.['cf-mitigated']?.toLowerCase() === 'challenge'
  || page?.headers?.['x-amzn-waf-action']?.toLowerCase() === 'challenge'
  || ACCESS_CHALLENGE_TITLE.test(extractTitle(page?.html) ?? '')
  || ACCESS_REDIRECT.test(page?.headers?.location ?? '')

function currentPublisherDocument(page, url, title) {
  if (page.status !== 200 || page.url !== url || !/^text\/html\b/i.test(page.headers?.['content-type'] ?? '')
    || hasPublicJobsSignal(page.html)) return null
  const head = activeHead(page.html)
  const document = readNativeDocument(page.html)
  const roots = document.nodes(node => node.tag === 'html')
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  if (head.titles.length !== 1 || head.titles[0] !== title || roots.length !== 1 || roots[0].attrs.lang?.toLowerCase() !== 'en-in'
    || canonicals.length !== 1 || canonicals[0].attrs.href !== url || document.nodes(node => node.tag === 'base').length) return null
  const relevantContent = document.nodes(node => ['a', 'button', 'form', 'script', 'h1', 'h2', 'h3'].includes(node.tag))
  if (relevantContent.some(node => (['a', 'button'].includes(node.tag)
      && RECRUITMENT_LABEL.test([document.text(node), node.attrs['aria-label'], node.attrs.title].filter(Boolean).join(' ')))
    || (/^h[1-3]$/.test(node.tag) && RECRUITMENT_HEADING.test(document.text(node)))
    || ['href', 'src', 'action', 'data-url', 'data-href'].some(attr => RECRUITMENT_DESTINATION.test(node.attrs[attr] ?? '')))
    || activeIframeSources(page.html).some(source => RECRUITMENT_DESTINATION.test(source))
    || activeRecruitmentNavigationDeclarations(page.html).length) return null
  return { document, head }
}

function verifyEmployeeEngagement(homepage, page) {
  const home = currentPublisherDocument(homepage, HOMEPAGE_URL, 'eMudhra | Digital Signature & PKI Services in India')
  const engagement = currentPublisherDocument(page, EMPLOYEE_ENGAGEMENT_URL, 'Employee Engagement & Life at eMudhra - India')
  if (!home || !engagement || !engagement.head.metas.some(meta => meta.property === 'og:site_name' && meta.content === COMPANY)) return false
  const declaresDestination = home.document.nodes(node => node.tag === 'a' && home.document.text(node) === 'Employee Engagement'
    && resolvesTo(node.attrs.href, HOMEPAGE_URL, EMPLOYEE_ENGAGEMENT_URL)).length > 0
  const returnsToBrand = engagement.document.nodes(node => node.tag === 'a' && engagement.document.hasClass(node, 'qx-brandlogo')
    && resolvesTo(node.attrs.href, EMPLOYEE_ENGAGEMENT_URL, HOMEPAGE_URL)).length > 0
  const main = engagement.document.nodes(node => node.tag === 'main')
  return declaresDestination && returnsToBrand && main.length === 1
    && engagement.document.nodes(node => node.tag === 'h1' && engagement.document.text(node) === 'Where People Come First', main[0]).length === 1
    && engagement.document.nodes(node => node.tag === 'h2' && engagement.document.text(node) === 'Employee Engagement Pillars', main[0]).length === 1
}

export const hasIndiaCareersSignal = (html = '') => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)

  return matchesCareersTitle(extractTitle(rawHtml), 'India')
    && normalized.includes('Current Openings')
    && normalized.includes('Open Positions')
    && normalized.includes('Explore Opportunities')
    && normalized.includes('See all openings')
    && /id=["']footer-india["']/i.test(rawHtml)
    && rawHtml.includes(PUBLISHED_OPENINGS_URL)
    && !hasPublicJobsSignal(rawHtml)
}

export const hasGlobalCareersSignal = (html = '') => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)

  return matchesCareersTitle(extractTitle(rawHtml), 'USA')
    && normalized.includes('Current Openings')
    && normalized.includes('Open Positions')
    && normalized.includes('Explore Opportunities')
    && normalized.includes('See all openings')
    && rawHtml.includes(PUBLISHED_OPENINGS_URL)
    && !hasPublicJobsSignal(rawHtml)
}

export const hasBrokenOpeningsSignal = (page = {}) => {
  const rawHtml = String(page?.html ?? '')
  const normalized = normalizeWhitespace(rawHtml)

  return Number(page?.status) === 404
    && extractTitle(rawHtml) === 'Page Not Found | eMudhra'
    && normalized.includes('Page Not Found')
    && normalized.includes("The page you're looking for doesn't exist or has been moved.")
    && normalized.includes('Go to Homepage')
    && !hasPublicJobsSignal(rawHtml)
}

export const sitemapHasCareersRoute = (xml = '') => {
  const rawXml = String(xml ?? '')
  const hasCareers = /<loc>\s*https:\/\/emudhra\.com\/en\/careers\s*<\/loc>/i.test(rawXml)
  const hasIndiaAlternate = /href=["']https:\/\/emudhra\.com\/en-in\/careers["']/i.test(rawXml)
  const hasCurrentGlobalAlternates = /hreflang=["']en["'][^>]*href=["']https:\/\/emudhra\.com\/en\/careers["']/i.test(rawXml)
    && /hreflang=["']x-default["'][^>]*href=["']https:\/\/emudhra\.com\/en\/careers["']/i.test(rawXml)
  return hasCareers && (hasIndiaAlternate || hasCurrentGlobalAlternates)
}

export const sitemapListsOpeningsRoute = (xml = '') => (
  /https:\/\/emudhra\.com\/en(?:-in)?\/careers-open-positions/i.test(String(xml ?? ''))
)

const isTerminalTransportError = error => ACCESS_STOP_STATUSES.has(Number(error?.status ?? error?.statusCode))
  || /\bHTTP\s+(?:401|403|429|451)\b|certificate|ERR_TLS_|CERT_HAS_EXPIRED|UNABLE_TO_(?:VERIFY_LEAF_SIGNATURE|GET_ISSUER_CERT_LOCALLY)/i.test(describeError(error))

export const isEmudhraVerifiedTimeoutBlocker = (error) =>
  /connect timeout error|timed out|timeout|fetch failed|getaddrinfo|err_connection_timed_out|other side closed|terminated/i
    .test(describeError(error))

async function verifyHistoricalCareers(homepage, indiaCareersPage, fetchVerifiedPage) {
  const currentCareersWithoutInventory = isReviewedCurrentCareers(indiaCareersPage, currentCareers.india)

  if (!currentCareersWithoutInventory && (Number(indiaCareersPage.status) !== 200 || !hasIndiaCareersSignal(indiaCareersPage.html))) {
    throw new Error('eMudhra verified India careers page no longer matches the known first-party surface')
  }

  const globalCareersPage = await fetchVerifiedPage(GLOBAL_CAREER_PAGE_URL)

  if (currentCareersWithoutInventory ? !isReviewedCurrentCareers(globalCareersPage, currentCareers.global)
    : Number(globalCareersPage.status) !== 200 || !hasGlobalCareersSignal(globalCareersPage.html)) {
    throw new Error('eMudhra verified global careers page no longer matches the known first-party surface')
  }

  for (const routeUrl of CHECKED_BROKEN_OPENINGS_URLS) {
    const routePage = await fetchVerifiedPage(routeUrl)

    if (!hasBrokenOpeningsSignal(routePage) || currentCareersWithoutInventory && routePage.url !== routeUrl) {
      throw new Error(`eMudhra verified broken openings route changed: ${routeUrl}`)
    }
  }

  const sitemapPage = await fetchVerifiedPage(SITEMAP_URL)
  const maps = [sitemapPage.html]
  if (/<sitemapindex\b/i.test(String(sitemapPage.html))) {
    const childUrls = [...String(sitemapPage.html).matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)].map(match => match[1])
    if (!childUrls.length || childUrls.length > 20 || new Set(childUrls).size !== childUrls.length
      || childUrls.some(url => !/^https:\/\/emudhra\.com\/sitemap-[a-z-]+\.xml$/.test(url))) {
      throw new Error('eMudhra verified sitemap changed')
    }
    for (const url of childUrls) {
      const child = await fetchVerifiedPage(url)
      if (Number(child.status) !== 200 || child.url !== url || !/<urlset\b/i.test(String(child.html))) {
        throw new Error('eMudhra verified sitemap changed')
      }
      maps.push(child.html)
    }
  }
  if (
    Number(sitemapPage.status) !== 200
    || !maps.some(sitemapHasCareersRoute)
    || maps.some(sitemapListsOpeningsRoute)
  ) {
    throw new Error('eMudhra verified sitemap changed')
  }

  if (currentCareersWithoutInventory) {
    if (homepage.url !== HOMEPAGE_URL || sitemapPage.url !== SITEMAP_URL) throw new Error('eMudhra current source identity changed')
    return attachInventoryEvidence([], {status:'coverage-gap',firstParty:true,listingComplete:false,
      lifecycleCleanupAllowed:false,surface:CAREER_PAGE_URL,pagesFetched:6 + maps.length - 1,
      reportedTotal:null,indiaFacetCount:null,verifiedAt:new Date().toISOString(),
      reason:'current-first-party-careers-no-public-role-inventory;historical-openings-routes-404;renderer-application-and-whole-employer-scope-unknown;zero-vacancies-not-established'})
  }
  return []
}

export const createEmudhraScraper = () => ({
  async run({ fetchPage = defaultFetchPage, fetchImpl, fetchBrowserPage, signal, now = () => new Date() } = {}) {
    const fetchVerifiedPage = async (url) => {
      signal?.throwIfAborted()
      let page
      try {
        page = await fetchPage(url, { fetchImpl, signal })
      } catch (error) {
        signal?.throwIfAborted()
        if (!fetchBrowserPage || !isEmudhraVerifiedTimeoutBlocker(error) || isTerminalTransportError(error)) throw error
        page = await fetchBrowserPage(url, { signal, redirect: 'manual', credentials: 'omit' })
      }
      signal?.throwIfAborted()
      if (hasAccessBoundary(page)) {
        throw Object.assign(new Error(`eMudhra public access boundary for ${url} (HTTP ${page.status})`), {
          status: page.status, failureKind: 'blocked_or_access_denied', softFailure: true, upstreamOutage: true, abortRetries: true,
        })
      }
      return page
    }

    let homepage
    try {
      homepage = await fetchVerifiedPage(HOMEPAGE_URL)
    } catch (error) {
      signal?.throwIfAborted()
      if (!isEmudhraVerifiedTimeoutBlocker(error) || isTerminalTransportError(error)) throw error
      return attachInventoryEvidence([], { status: 'coverage-gap', surface: CAREER_PAGE_URL, firstParty: false,
        listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 0, verifiedAt: now(), reason: 'emudhra-publisher-network-timeout' })
    }

    if (Number(homepage.status) !== 200 || !hasHomepageSignal(homepage.html)) {
      throw new Error('eMudhra verified homepage no longer matches the known India homepage surface')
    }

    const indiaCareersPage = await fetchVerifiedPage(CAREER_PAGE_URL)
    if (indiaCareersPage.status === 301 && indiaCareersPage.url === CAREER_PAGE_URL
      && resolvesTo(indiaCareersPage.headers?.location, CAREER_PAGE_URL, EMPLOYEE_ENGAGEMENT_URL)) {
      const engagementPage = await fetchVerifiedPage(EMPLOYEE_ENGAGEMENT_URL)
      if (!verifyEmployeeEngagement(homepage, engagementPage)) {
        throw new Error('eMudhra verified India employee engagement publisher or public recruitment surface changed')
      }
      return attachInventoryEvidence([], { status: 'coverage-gap', surface: EMPLOYEE_ENGAGEMENT_URL, firstParty: true,
        listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 3, verifiedAt: now(),
        reason: 'emudhra-india-careers-redirects-to-employee-engagement;current-vacancies-and-role-geography-unknown' })
    }

    return verifyHistoricalCareers(homepage, indiaCareersPage, fetchVerifiedPage)
  },
})

export const run = async (options = {}) => createEmudhraScraper().run(options)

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
