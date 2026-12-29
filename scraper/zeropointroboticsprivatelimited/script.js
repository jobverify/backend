import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'zeropointroboticsprivatelimited'
export const COMPANY = 'Zeropoint Robotics Private Limited'
export const VERIFIED_ON = '2026-07-13'
export const VERIFIED_SURFACE_SUMMARY =
  'No trustworthy first-party careers surface was discoverable on July 13, 2026; the verified Zeropoint Robotics first-party homepage and careers-like routes all redirected to the same HugeDomains parked page for zeropointrobotics.com.'
export const PARKED_TARGET_URL =
  'https://www.hugedomains.com/domain_profile.cfm?d=zeropointrobotics.com'
export const CHECKED_ROUTE_URLS = [
  'http://zeropointrobotics.com/',
  'http://www.zeropointrobotics.com/',
  'http://zeropointrobotics.com/careers',
  'http://www.zeropointrobotics.com/careers',
  'http://zeropointrobotics.com/jobs',
  'http://www.zeropointrobotics.com/jobs',
]

export const HOMEPAGE_URL = CHECKED_ROUTE_URLS[0]
const ACCESS_DENIAL_STATUSES = new Set([401, 402, 403, 406, 407, 429, 451])
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])

const PUBLIC_JOBS_SIGNAL_PATTERNS = [
  /"@type"\s*:\s*"JobPosting"/i,
  /\bcurrent openings\b/i,
  /\bopen positions?\b/i,
  /\bjob openings?\b/i,
  /\bcareer opportunities\b/i,
  /\bjoin our team\b/i,
  /\bapply now\b/i,
  /\bview jobs\b/i,
  /\bsearch jobs\b/i,
  /boards\.greenhouse\.io/i,
  /job-boards\.greenhouse\.io/i,
  /jobs\.lever\.co/i,
  /ashbyhq\.com/i,
  /myworkdayjobs/i,
  /workdayjobs/i,
  /smartrecruiters/i,
  /jobvite/i,
  /successfactors/i,
]

const defaultFetchPage = async (url, { signal, fetchImpl }) => {
  const response = await boundedDeclaredPublicGet(url, {
    signal, timeoutMs: 15000, overflowError: Error('Zeropoint Robotics public response exceeded the read limit'),
    fetchImpl: (target, options) => fetchImpl(target, { ...options, credentials: 'omit',
      headers: { Accept: 'text/html,application/xhtml+xml' } }),
  })
  return {
    status: response.status,
    url: response.url,
    html: Buffer.from(response.bodyBase64, 'base64').toString('utf8'),
    location: response.headers.location ?? null,
    retryAfter: response.headers['retry-after'] ?? null,
    accessChallenge: response.headers['cf-mitigated'] === 'challenge' || response.headers['x-amzn-waf-action'] === 'challenge',
  }
}

const normalizeWhitespace = (value) =>
  String(value ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#39;|&apos;|&rsquo;|&#8217;|&#x2019;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, '&')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const declaredParkingTarget = page => {
  if (!REDIRECT_STATUSES.has(page.status) || typeof page.location !== 'string' || !page.location) return null
  try {
    const location = new URL(page.location, HOMEPAGE_URL).href
    return location === PARKED_TARGET_URL ? location : null
  } catch {
    return null
  }
}

export const hasPublicJobsSignal = (html) =>
  PUBLIC_JOBS_SIGNAL_PATTERNS.some((pattern) => pattern.test(String(html ?? '')))

export const hasVerifiedParkedPageSignal = ({ status, url, html } = {}) => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml).toLowerCase()

  return status === 200
    && url === PARKED_TARGET_URL
    && /<title>\s*ZeropointRobotics\.com is for sale \| HugeDomains\s*<\/title>/i.test(rawHtml)
    && normalized.includes('zeropointrobotics.com is for sale')
    && normalized.includes('buy now')
    && normalized.includes('hugedomains')
    && !hasPublicJobsSignal(rawHtml)
}

const inventoryHold = (now, reason, pagesFetched = 0) => ({
  status: 'coverage-gap', surface: HOMEPAGE_URL, firstParty: false,
  listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched,
  reportedTotal: null, indiaFacetCount: null, verifiedAt: now(), reason,
})

export const createZeropointRoboticsScraper = () => ({
  async run({ fetchPage = defaultFetchPage, fetchImpl = fetch, signal, now = () => new Date().toISOString() } = {}) {
    const read = async (url) => {
      signal?.throwIfAborted()
      const page = await fetchPage(url, { signal, fetchImpl })
      signal?.throwIfAborted()
      if (page?.url !== url) throw new Error('Zeropoint Robotics public response left the exact requested route')
      const accessChallenge = page.accessChallenge === true
        || /<title[^>]*>\s*(?:Just a moment|Access denied|Request unsuccessful|Attention required)|\bcf-chl-opt\b/i.test(page.html)
      if (accessChallenge || ACCESS_DENIAL_STATUSES.has(page.status)) {
        const reason = 'Zeropoint Robotics ' + (url === HOMEPAGE_URL ? 'configured homepage' : 'declared parking destination')
          + ' returned HTTP ' + page.status + (accessChallenge ? ' with an access challenge.' : ' with restricted access.')
        throw Object.assign(new Error(reason), {
          status: page.status, accessChallenge, retryAfter: page.retryAfter ?? null, requestUrl: url,
          abortRetries: true, softFailure: true, upstreamOutage: true, failureKind: 'blocked_or_access_denied',
          inventoryEvidence: inventoryHold(now, reason),
        })
      }
      return page
    }
    const homepage = await read(HOMEPAGE_URL)
    const target = declaredParkingTarget(homepage)
    if (!target) {
      const reason = homepage.status === 200 && hasPublicJobsSignal(homepage.html)
        ? 'The configured Zeropoint Robotics homepage appears to expose public jobs. Employer vacancy coverage is unverified.'
        : 'The configured Zeropoint Robotics homepage did not establish a verified employer vacancy surface.'
      return attachInventoryEvidence([], inventoryHold(now, reason))
    }
    const seller = await read(target)
    const parked = hasVerifiedParkedPageSignal(seller)
    const reason = parked
      ? 'The exact Zeropoint Robotics homepage declares a verified domain-sale destination. Employer vacancy coverage is unverified.'
      : 'The exact Zeropoint Robotics homepage declares a domain broker. Its public response did not verify employer vacancy coverage.'
    return attachInventoryEvidence([], inventoryHold(now, reason, parked ? 1 : 0))
  },
})

export const run = async (options = {}) => createZeropointRoboticsScraper().run(options)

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
