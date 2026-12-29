import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'hanu'
export const COMPANY = 'Hanu'
export const HOMEPAGE_URL = 'https://www.hanu.com/'
export const HOMEPAGE_REDIRECT_URL = 'https://www.insight.com/en_US/home.html/'
export const INSIGHT_CAREERS_URL = 'https://www.insight.com/en_US/careers.html'
export const INSIGHT_INDIA_CAREERS_URL = 'https://www.insight.com/en_US/careers/india.html'
export const INSIGHT_BOARD_URL = 'https://careers.insight.com/careers?location=India&pid=171812976090&domain=insight.com&triggerGoButton=true&triggerGoButton=false'
export const CAREERS_ROUTE_URLS = [
  'https://www.hanu.com/careers',
  'https://www.hanu.com/careers/',
  'https://www.hanu.com/jobs',
  'https://www.hanu.com/jobs/',
  'https://www.hanu.com/company/careers',
]

const REDIRECT_STATUS_CODES = new Set([301, 302, 307, 308])
const PUBLIC_JOBS_SIGNAL_PATTERNS = [
  /\bcurrent openings\b/i,
  /\bopen positions\b/i,
  /\bjob openings\b/i,
  /\bsearch jobs\b/i,
  /\bjob search\b/i,
  /\bapply now\b/i,
  /jobs\.lever\.co/i,
  /boards\.greenhouse\.io/i,
  /job-boards\.greenhouse\.io/i,
  /ashbyhq\.com/i,
  /myworkdayjobs/i,
  /workdayjobs/i,
  /smartrecruiters/i,
  /jobvite/i,
  /greenhouse\.io/i,
]

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&#39;|&apos;|&rsquo;/gi, "'")
  .replace(/&quot;/gi, '"')
  .replace(/&amp;/gi, '&')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const normalizeComparableUrl = (value) => {
  const input = String(value ?? '').trim()
  if (!input) return ''

  try {
    const url = new URL(input)
    url.hash = ''
    return url.toString().replace(/\/$/, '')
  } catch {
    return input.replace(/\/$/, '')
  }
}

export const hasOfficialHomepageSignal = (html) => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)

  return /<title>\s*Insight\s*\|\s*Insight Enterprises\s*\|\s*Insight\s*<\/title>/i.test(rawHtml)
    && /Insight Enterprises,\s*Inc\./i.test(normalized)
    && /NASDAQ:\s*NSIT/i.test(normalized)
}

export const hasPublicJobsSignal = (html) =>
  PUBLIC_JOBS_SIGNAL_PATTERNS.some((pattern) => pattern.test(String(html ?? '')))

export const getExpectedCareersRedirectTarget = (routeUrl) => {
  switch (routeUrl) {
    case 'https://www.hanu.com/careers':
      return 'https://www.insight.com/en_US/home.html/careers'
    case 'https://www.hanu.com/careers/':
      return 'https://www.insight.com/en_US/home.html/careers/'
    case 'https://www.hanu.com/jobs':
      return 'https://www.insight.com/en_US/home.html/jobs'
    case 'https://www.hanu.com/jobs/':
      return 'https://www.insight.com/en_US/home.html/jobs/'
    case 'https://www.hanu.com/company/careers':
      return 'https://www.insight.com/en_US/home.html/company/careers'
    default:
      return null
  }
}

export const isVerifiedHomepageRedirect = (page = {}) =>
  REDIRECT_STATUS_CODES.has(Number(page?.status))
  && normalizeComparableUrl(page?.headers?.location) === normalizeComparableUrl(HOMEPAGE_REDIRECT_URL)

export const isVerifiedCareersRouteRedirect = ({ routeUrl, page = {} } = {}) => {
  const expectedTarget = getExpectedCareersRedirectTarget(routeUrl)
  if (!expectedTarget) return false

  return REDIRECT_STATUS_CODES.has(Number(page?.status))
    && normalizeComparableUrl(page?.headers?.location) === normalizeComparableUrl(expectedTarget)
}

const currentUrls = [HOMEPAGE_URL, HOMEPAGE_REDIRECT_URL, INSIGHT_CAREERS_URL, INSIGHT_INDIA_CAREERS_URL, INSIGHT_BOARD_URL]
const hold = message => firstPartyFailure(SOURCE, message, { failureKind: 'coverage_gap', sourceScopeComplete: false })

function readInsightPage(page, expectedTitle) {
  const titles = activeHead(page.body).titles
  if (titles.some(title => /^(?:access denied|just a moment|verify you are human|request blocked)\b/i.test(title))) {
    throw firstPartyFailure(SOURCE, 'The declared Insight publisher returned an access challenge', {
      failureKind: 'blocked_or_access_denied', upstreamOutage: true, accessChallenge: true,
      httpStatus: page.status, responseUrl: page.url, sourceScopeComplete: false,
    })
  }
  if (titles.length !== 1 || titles[0] !== expectedTitle) throw hold('The current Insight publisher identity changed')
  return readNativeDocument(page.body)
}

function hasInsightLink(doc, from, target, label) {
  return doc.nodes(node => node.tag === 'a' && label.test(doc.text(node))
    && Boolean(node.attrs.href) && URL.canParse(node.attrs.href, from)
    && new URL(node.attrs.href, from).href === target).length > 0
}

function readInsightPostingMetadata(board) {
  const scripts = board.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json'
    && /"JobPosting"/.test(node.raw ?? ''))
  return scripts.flatMap(node => {
    let model
    try {
      model = JSON.parse(node.raw)
    } catch {
      throw hold('Insight recruiting posting metadata could not be verified')
    }
    const records = Array.isArray(model) ? model : Array.isArray(model?.['@graph']) ? model['@graph'] : [model]
    const textValue = value => typeof value === 'string' ? value : null
    return records.filter(record => record?.['@type'] === 'JobPosting').map(record => ({
      title: textValue(record.title), employer: textValue(record.hiringOrganization?.name),
      posted: textValue(record.datePosted), validThrough: textValue(record.validThrough),
    }))
  })
}

async function runCurrentHanu(options) {
  const reader = createCurrentNativeReader(options, { source: SOURCE,
    admitted: currentUrls.map(url => [url, 'html']), requestLimit: currentUrls.length,
    redirects: [[HOMEPAGE_URL, 301, HOMEPAGE_REDIRECT_URL]] })
  const audit = () => ({ source: SOURCE, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    originalResponses: reader.stats().receipts.map(({ requestedUrl, finalUrl, status, bytes, sha256 }) =>
      ({ url: requestedUrl, finalUrl, status, bytes, sha256 })) })

  try {
    const handoff = await reader.read(HOMEPAGE_URL)
    if (handoff.declaredTarget !== HOMEPAGE_REDIRECT_URL) throw hold('The configured Hanu domain no longer declares the current Insight handoff')
    const homepage = readInsightPage(await reader.read(HOMEPAGE_REDIRECT_URL), 'Insight | Insight Enterprises | Insight')
    if (!hasInsightLink(homepage, HOMEPAGE_REDIRECT_URL, INSIGHT_CAREERS_URL, /build your career at Insight/i)) {
      throw hold('Insight no longer declares the observed Careers page on its homepage')
    }
    const careers = readInsightPage(await reader.read(INSIGHT_CAREERS_URL), 'Insight Careers & Job Search | Jobs at Insight | Insight')
    if (!hasInsightLink(careers, INSIGHT_CAREERS_URL, INSIGHT_INDIA_CAREERS_URL, /^India$/i)) {
      throw hold('Insight Careers no longer declares the observed India recruiting page')
    }
    const india = readInsightPage(await reader.read(INSIGHT_INDIA_CAREERS_URL), 'Insight India | Insight Jobs In India | India Jobs | Jobs at Insight in India | Insight')
    if (!hasInsightLink(india, INSIGHT_INDIA_CAREERS_URL, INSIGHT_BOARD_URL, /^(?:view all jobs|search jobs)$/i)) {
      throw hold('Insight India no longer declares the observed recruiting board')
    }
    const board = readInsightPage(await reader.read(INSIGHT_BOARD_URL), 'Careers at Insight')
    const postingMetadata = readInsightPostingMetadata(board)
    const hasHanuMention = [homepage, careers, india, board].some(document =>
      document.nodes(node => node.tag === 'body').some(node => /\bHanu\b/i.test(document.text(node))))
    if (hasHanuMention || postingMetadata.some(record => typeof record.employer === 'string' && /\bHanu\b/i.test(record.employer))) {
      throw hold('A current Insight surface names Hanu and needs a separate employer inventory check')
    }
    const resumption = careers.nodes(node => /^h[1-4]$/.test(node.tag))
      .map(node => careers.text(node).match(/recruiting activities are expected to resume on ([A-Za-z]+ \d{1,2}, \d{4})/i)?.[1])
      .find(Boolean) ?? null
    reader.check()
    const jobs = []
    const evidence = { ...audit(), publisher: 'Insight', publisherIndiaPage: INSIGHT_INDIA_CAREERS_URL,
      publisherBoard: INSIGHT_BOARD_URL, publisherExpectedRecruitingResumption: resumption,
      observedPublisherPostingMetadata: postingMetadata, hanuEmployerScopeVerified: false }
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: evidence })
    return attachInventoryEvidence(jobs, { status: 'coverage-gap', firstParty: true, surface: INSIGHT_BOARD_URL,
      listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: evidence.originalResponses.length,
      verifiedAt: options.now?.() ?? new Date().toISOString(), reason: 'insight-recruiting-publisher-hanu-employer-scope-unverified' })
  } catch (error) {
    options.signal?.throwIfAborted()
    if (error && typeof error === 'object' && Object.isExtensible(error)) {
      Object.defineProperty(error, 'nativeCollectionEvidence', { configurable: true, value: audit() })
    }
    throw error
  } finally {
    reader.close()
  }
}

export const createHanuScraper = () => ({
  async run(options = {}) {
    const { fetchPage } = options
    if (!fetchPage) return runCurrentHanu(options)
    const homepageRedirect = await fetchPage(HOMEPAGE_URL, { manualRedirect: true })
    if (!isVerifiedHomepageRedirect(homepageRedirect)) {
      throw new Error('Hanu homepage redirect no longer matches the verified first-party surface')
    }

    const redirectedHomepage = await fetchPage(HOMEPAGE_REDIRECT_URL)
    if (redirectedHomepage.status !== 200 || !hasOfficialHomepageSignal(redirectedHomepage.html)) {
      throw new Error('Hanu redirected official homepage no longer matches the verified public surface')
    }

    if (hasPublicJobsSignal(redirectedHomepage.html)) {
      throw new Error('Hanu redirected official homepage now appears to expose a public jobs surface')
    }

    for (const careersRouteUrl of CAREERS_ROUTE_URLS) {
      const careersRedirect = await fetchPage(careersRouteUrl, { manualRedirect: true })
      if (!isVerifiedCareersRouteRedirect({ routeUrl: careersRouteUrl, page: careersRedirect })) {
        throw new Error('Hanu careers route redirect no longer matches the verified first-party surface')
      }

      const careersTargetUrl = getExpectedCareersRedirectTarget(careersRouteUrl)
      const careersTarget = await fetchPage(careersTargetUrl)

      if (careersTarget.status !== 200 || !hasOfficialHomepageSignal(careersTarget.html)) {
        throw new Error('Hanu careers route target no longer resolves to the verified public homepage shell')
      }

      if (hasPublicJobsSignal(careersTarget.html)) {
        throw new Error('Hanu careers route target now appears to expose a public jobs surface')
      }
    }

    return []
  },
})

export const run = async (options = {}) => createHanuScraper().run(options)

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
