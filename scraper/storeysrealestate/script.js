import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'storeysrealestate'
export const COMPANY = 'Storeys Real Estate'
export const HOMEPAGE_URL = 'https://www.storeys.ae/'
export const CANONICAL_HOMEPAGE_URL = 'https://storeys.ae/'
export const CAREERS_URL = 'https://www.storeys.ae/careers'
export const CURRENT_CAREERS_URL = 'https://storeys.ae/careers.html'
export const CAREERS_API_URL = 'https://api.storeys.ae/api/v1/careers'

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'
const REQUEST_TIMEOUT_MS = 15000
const REDIRECT_STATUSES = new Set([301, 302, 307, 308])
const ACCESS_DENIAL_STATUSES = new Set([401, 402, 403, 406, 407, 429, 451])

const PUBLIC_JOBS_SIGNAL_PATTERNS = [
  /"@type"\s*:\s*"JobPosting"/i,
  /\bcurrent openings\b/i,
  /\bopen positions?\b/i,
  /\bjob openings?\b/i,
  /\bcareer opportunities\b/i,
  /\bsearch jobs\b/i,
  /\bview openings\b/i,
  /\bapply now\b/i,
  /\bjob description\b/i,
  /\bjoin our team\b/i,
  /\bwe(?:'re| are)? hiring\b/i,
  /boards\.greenhouse\.io/i,
  /job-boards\.greenhouse\.io/i,
  /jobs\.lever\.co/i,
  /ashbyhq\.com/i,
  /workdayjobs/i,
  /myworkdayjobs/i,
  /smartrecruiters/i,
  /jobvite/i,
  /breezy\.hr/i,
]

const CERTIFICATE_ERROR_PATTERNS = [
  /\bcertificate has expired\b/i,
  /\bcert_has_expired\b/i,
  /\berr_cert_date_invalid\b/i,
  /\bdepth_zero_self_signed_cert\b/i,
  /\bself[-\s]signed certificate\b/i,
  /\bunable to verify the first certificate\b/i,
]

const TIMEOUT_ERROR_PATTERNS = [
  /\btimeout\b/i,
  /\btimed out\b/i,
  /\boperation was aborted\b/i,
  /\baborted\b/i,
  /\bund_err_connect_timeout\b/i,
  /\bheaders timeout\b/i,
  /\bbody timeout\b/i,
  /\bconnect timeout\b/i,
]

const createTimeoutSignal = (timeoutMs) => {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return undefined
  }

  if (typeof AbortSignal?.timeout === 'function') {
    return AbortSignal.timeout(timeoutMs)
  }

  const controller = new AbortController()
  setTimeout(() => controller.abort(), timeoutMs)
  return controller.signal
}

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\\u003c/gi, '<')
  .replace(/\\u003e/gi, '>')
  .replace(/\\u0026/gi, '&')
  .replace(/\\\//g, '/')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const extractErrorMessage = (error) =>
  String(error?.cause?.message ?? error?.message ?? error ?? '')

const isOfficialDomainUrl = (value) => {
  try {
    const hostname = new URL(value).hostname.toLowerCase()
    return hostname === 'storeys.ae'
      || hostname === 'www.storeys.ae'
      || hostname === 'api.storeys.ae'
  } catch {
    return false
  }
}

const hasAccessChallenge = html => /<title[^>]*>\s*(?:Just a moment|Access denied|Request unsuccessful|Attention required)|\bcf-chl-opt\b/i
  .test(html)

const defaultFetchPage = async (url, { signal } = {}) => {
  const read = async (target) => {
    const timeout = createTimeoutSignal(REQUEST_TIMEOUT_MS)
    const response = await fetch(target, {
      method: 'GET',
      credentials: 'omit',
      redirect: 'manual',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.8,*/*;q=0.7',
      },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
    if (response.url !== target) throw new Error('Storeys public response URL did not match the requested route')
    const html = await response.text()
    const header = name => response.headers?.get?.(name) ?? null
    return {
      status: response.status,
      url: response.url,
      contentType: header('content-type') ?? '',
      location: header('location'),
      retryAfter: header('retry-after'),
      accessChallenge: header('cf-mitigated') === 'challenge' || header('x-amzn-waf-action') === 'challenge'
        || hasAccessChallenge(html),
      html,
      errorMessage: '',
    }
  }
  try {
    signal?.throwIfAborted()
    const first = await read(url)
    if (url === HOMEPAGE_URL && REDIRECT_STATUSES.has(first.status) && !first.accessChallenge
      && first.location === CANONICAL_HOMEPAGE_URL) {
      return await read(CANONICAL_HOMEPAGE_URL)
    }
    return first
  } catch (error) {
    signal?.throwIfAborted()
    const errorMessage = extractErrorMessage(error)

    return {
      status: hasTimeoutError(errorMessage) ? 'TIMEOUT' : 'NETWORK_ERROR',
      url,
      contentType: '',
      html: '',
      errorMessage,
    }
  }
}

export const hasPublicJobsSignal = (value) =>
  PUBLIC_JOBS_SIGNAL_PATTERNS.some((pattern) => pattern.test(String(value ?? '')))

export const hasRecoverableCertificateError = (value) =>
  CERTIFICATE_ERROR_PATTERNS.some((pattern) => pattern.test(String(value ?? '')))

export const hasTimeoutError = (value) =>
  TIMEOUT_ERROR_PATTERNS.some((pattern) => pattern.test(String(value ?? '')))

export const hasBrokenWordPressJsonSignal = (page = {}) => {
  const raw = String(page.html ?? '')
  const normalized = normalizeWhitespace(raw)

  return Number(page.status) === 500
    && isOfficialDomainUrl(page.url || '')
    && /application\/json/i.test(String(page.contentType || ''))
    && /"code"\s*:\s*"internal_server_error"/i.test(raw)
    && /"status"\s*:\s*500/i.test(raw)
    && normalized.includes('There has been a critical error on this website.')
    && normalized.includes('Learn more about troubleshooting WordPress.')
    && !hasPublicJobsSignal(raw)
}

export const hasUnavailableCareersApiSignal = (page = {}) => {
  if (hasPublicJobsSignal(page.html)) {
    return false
  }

  if (!isOfficialDomainUrl(page.url || CAREERS_API_URL)) {
    return false
  }

  if (String(page.status) === 'TIMEOUT') {
    return hasTimeoutError(page.errorMessage)
  }

  return hasBrokenWordPressJsonSignal(page)
}


const isVerifiedPageUrl = (value, expectedPath) => {
  try {
    const url = new URL(value)
    return ['https://storeys.ae', 'https://www.storeys.ae'].includes(url.origin)
      && url.pathname === expectedPath
      && !url.search
      && !url.hash
      && !url.username
      && !url.password
  } catch {
    return false
  }
}

const hasCanonicalHomepageIdentity = (raw) => {
  const { nodes, text } = readNativeDocument(raw)
  const [head] = nodes(node => node.tag === 'head')
  if (!head) return false
  const titles = nodes(node => node.tag === 'title', head)
  const canonical = nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical', head)
  if (titles.length !== 1 || titles[0].raw?.trim() !== 'Real Estate Company in Dubai: Off-Plan &amp; Ready | STOREYS'
    || canonical.length !== 1 || canonical[0].attrs.href !== CANONICAL_HOMEPAGE_URL
    || nodes(node => node.tag === 'base' && !!node.attrs.href, head).length) return false
  const identities = nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json', head)
    .flatMap(node => {
      try {
        const schema = JSON.parse(node.raw)
        return Array.isArray(schema?.['@graph']) ? schema['@graph'] : [schema]
      } catch {
        return []
      }
    })
    .filter(entity => entity?.['@type'] === 'RealEstateAgent')
  if (identities.length !== 1) return false
  const [business] = identities
  return business.name === 'STOREYS Real Estate' && business.url === CANONICAL_HOMEPAGE_URL
    && business.email === 'enquiries@storeys.ae' && business.address?.addressCountry === 'AE'
    && business.address?.addressLocality === 'Dubai'
    && nodes(node => node.tag === 'a' && ['careers.html', '/careers.html', CURRENT_CAREERS_URL].includes(node.attrs.href))
      .some(node => /^(?:See )?careers\b/i.test(text(node)))
}

const homepageProfile = (page) => {
  if (Number(page.status) !== 200 || !isVerifiedPageUrl(page.url, '/')) return null
  const raw = String(page.html ?? '')
  const historical = /<title>\s*Off-Plan &amp; Ready Property in Dubai \| Storeys Real Estate\s*<\/title>/i.test(raw)
    && /<link\b[^>]*rel=["']canonical["'][^>]*href=["']https:\/\/storeys\.ae\/["']/i.test(raw)
    && /href=["']careers\.html["']/i.test(raw)
    && /mailto:enquiries@storeys\.ae/i.test(raw)
    && normalizeWhitespace(raw).includes('Off-plan and ready homes in Dubai, Sharjah and Abu Dhabi.')
  if (historical) return 'historical'
  return page.url === CANONICAL_HOMEPAGE_URL && /^text\/html\b/i.test(page.contentType ?? '')
    && hasCanonicalHomepageIdentity(raw) ? 'current' : null
}

export const hasCurrentStoreysHomepage = (page = {}) => homepageProfile(page) !== null

const hasCurrentStoreysLegalIdentity = (raw) => {
  for (const match of raw.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const schema = JSON.parse(match[1])
      const entities = Array.isArray(schema['@graph']) ? schema['@graph'] : [schema]
      if (entities.some(entity => entity['@type'] === 'RealEstateAgent'
        && entity.name === 'Storeys Real Estate LLC'
        && entity.url === 'https://storeys.ae/'
        && entity.email === 'hiring@storeys.ae'
        && entity.address?.addressCountry === 'AE'
        && entity.address?.addressLocality === 'Dubai')) return true
    } catch {
      return false
    }
  }
  return false
}

export const hasCurrentStoreysResumeIntake = (page = {}) => {
  const raw = String(page.html ?? '')
  const text = normalizeWhitespace(raw)
  const scriptSources = [...raw.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(match => match[1])
  return Number(page.status) === 200
    && isVerifiedPageUrl(page.url, '/careers.html')
    && /<title>\s*Careers at Storeys Real Estate — Dubai, Abu Dhabi &amp; Sharjah\s*<\/title>/i.test(raw)
    && /<link\b[^>]*rel=["']canonical["'][^>]*href=["']https:\/\/storeys\.ae\/careers\.html["']/i.test(raw)
    && hasCurrentStoreysLegalIdentity(raw)
    && /href=["']mailto:hiring@storeys\.ae["']/i.test(raw)
    && text.includes('Real estate careers in Dubai, Abu Dhabi and Sharjah.')
    && text.includes('Your CV is emailed to our hiring team and is not stored on this website.')
    && /<form\b[^>]*id=["']jobForm["']/i.test(raw)
    && /<input\b[^>]*name=["']cv["'][^>]*accept=["']application\/pdf,\.pdf["']/i.test(raw)
    && /fetch\(\s*["']\/api\/bewerbung["']\s*,\s*\{\s*method\s*:\s*["']POST["']\s*,\s*body\s*:\s*daten\s*\}/.test(raw)
    && scriptSources.every(src => src === '/_vercel/insights/script.js')
    && !/\bname=["'](?:job|jobId|role|roleId|position|department|city)["']/i.test(raw)
    && !hasPublicJobsSignal(raw.replace(/\bapply now\b/gi, ''))
}

const inventoryUnavailable = (message, surface, pagesFetched, firstParty) =>
  Object.assign(new Error(message), {
    code: 'STOREYS_INVENTORY_UNAVAILABLE',
    softFailure: true,
    failureKind: 'upstream_inventory_unavailable',
    abortRetries: true,
    inventoryEvidence: {
      status: 'discovery-only',
      surface,
      firstParty,
      listingComplete: false,
      lifecycleCleanupAllowed: false,
      pagesFetched,
      reportedTotal: null,
      indiaFacetCount: null,
      verifiedAt: new Date().toISOString(),
      reason: message,
    },
  })

export const createStoreysRealEstateScraper = () => ({
  async run({ fetchPage = defaultFetchPage, signal, now = () => new Date().toISOString() } = {}) {
    const read = async (url) => {
      signal?.throwIfAborted()
      const page = await fetchPage(url, { signal })
      signal?.throwIfAborted()
      const status = Number(page.status)
      const accessChallenge = page.accessChallenge === true || hasAccessChallenge(page.html)
      if (accessChallenge || ACCESS_DENIAL_STATUSES.has(status)) {
        throw Object.assign(new Error('Storeys public request returned restricted access at HTTP ' + status), {
          status, accessChallenge, retryAfter: page.retryAfter ?? null, abortRetries: true,
          softFailure: true, failureKind: 'blocked_or_access_denied', upstreamOutage: true,
        })
      }
      return page
    }
    const homepage = await read(HOMEPAGE_URL)
    const profile = homepageProfile(homepage)
    if (profile) {
      const careersPage = await read(CURRENT_CAREERS_URL)
      if ((profile === 'current' && careersPage.url !== CURRENT_CAREERS_URL) || !hasCurrentStoreysResumeIntake(careersPage)) {
        throw new Error('Storeys careers page no longer matches the verified first-party UAE resume intake')
      }
      if (profile === 'current') {
        return attachInventoryEvidence([], {
          status: 'coverage-gap', surface: CURRENT_CAREERS_URL, firstParty: true,
          listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 2,
          reportedTotal: null, indiaFacetCount: null, verifiedAt: now(),
          reason: 'Storeys publishes a generic UAE resume intake. Public role inventory and India coverage are unverified.',
        })
      }
      throw inventoryUnavailable(
        'Storeys public careers inventory is unavailable: the first-party careers page provides a generic UAE resume intake; role-level public job inventory remains unverified',
        CURRENT_CAREERS_URL,
        2,
        true,
      )
    }

    if (!hasBrokenWordPressJsonSignal(homepage)) {
      const networkDetail = homepage.errorMessage ? ': ' + homepage.errorMessage : ''
      throw new Error('Storeys official homepage no longer matches a verified first-party surface' + networkDetail)
    }

    const careersPage = await read(CAREERS_URL)
    if (!hasBrokenWordPressJsonSignal(careersPage)) {
      throw new Error('Storeys careers page no longer matches the verified broken first-party surface')
    }

    const careersApi = await read(CAREERS_API_URL)
    if (!hasUnavailableCareersApiSignal(careersApi)) {
      throw new Error('Storeys careers api no longer matches the verified unavailable first-party surface')
    }

    throw inventoryUnavailable(
      'Storeys public careers inventory is unavailable: the official site and careers API are unavailable; role-level public job inventory remains unverified',
      CAREERS_URL,
      3,
      false,
    )
  },
})

export const run = async (options = {}) => createStoreysRealEstateScraper().run(options)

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
