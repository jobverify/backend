import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { MAHANAGAR_GAS_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = MAHANAGAR_GAS_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const COMPANY_DOMAIN = PROVIDER_METADATA.companyDomain
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const CURRENT_OPPORTUNITIES_URL = PROVIDER_METADATA.currentOpportunitiesUrl

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'
const REQUEST_TIMEOUT_MS = 10000
const PUBLIC_CLIENT_URL = new URL('main.js', HOMEPAGE_URL).href

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&amp;|&#038;/gi, '&')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const hasCurrentPublisherShell = (html) => {
  const { titles, metas } = activeHead(html)
  if (titles.length !== 1 || titles[0] !== 'Mahanagar Gas Limited (MGL) | Official Website'
    || !metas.some(meta => meta.property === 'og:site_name' && meta.content === OFFICIAL_BRAND_NAME)) return false
  const document = readNativeDocument(html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const apps = document.nodes(node => node.tag === 'app-root')
  const clients = document.nodes(node => node.tag === 'script' && node.attrs.type === 'module'
    && URL.canParse(node.attrs.src, HOMEPAGE_URL) && new URL(node.attrs.src, HOMEPAGE_URL).href === PUBLIC_CLIENT_URL)
  return canonicals.length === 1 && canonicals[0].attrs.href === HOMEPAGE_URL && apps.length === 1 && clients.length === 1
}

export const hasOfficialMahanagarGasSurfaceSignal = (html = '') => {
  if (hasCurrentPublisherShell(html)) return true
  const { titles } = activeHead(html)
  const normalized = normalizeWhitespace(html)

  return titles.length === 1 && /^Mahanagar Gas Limited,?\s*\(MGL\)$/i.test(titles[0])
    && /Mahanagar Gas Limited/i.test(normalized)
    && (
      (
        /PNG Rate/i.test(normalized)
        && /CNG Rate/i.test(normalized)
        && /Emergency No\s*18002669944/i.test(normalized)
      )
      || /Pioneering Natural Gas Solutions in India/i.test(normalized)
      || /Caution Notice/i.test(normalized)
    )
}

export const hasPublicJobsSignal = (html = '') => {
  const page = String(html ?? '')
  const normalized = normalizeWhitespace(page)

  if (/boards-api\.greenhouse|job-boards\.greenhouse|greenhouse\.io|lever\.co|smartrecruiters|workdayjobs|darwinbox|peoplestrong|jobvite|icims/i.test(page)) {
    return true
  }

  return /\b(current openings|open positions|job openings|vacancies|search jobs)\b/i.test(normalized)
    && /\b(apply now|job detail|role|position|location|department)\b/i.test(normalized)
}

export const isExpectedNoPublicJobsSurface = (surface = {}) =>
  Number(surface?.status) === 200
    && hasOfficialMahanagarGasSurfaceSignal(surface?.html)
    && !hasPublicJobsSignal(surface?.html)

const defaultProbeUrl = async (url, { fetchImpl = fetch, signal } = {}) => {
  const response = await boundedDeclaredPublicGet(url, {
    signal,
    timeoutMs: REQUEST_TIMEOUT_MS,
    overflowError: new Error('Mahanagar Gas publisher exceeded the public read bound'),
    fetchImpl: (request, init) => fetchImpl(request, {
      ...init,
      credentials: 'omit',
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' },
    }),
  })
  return {
    url, finalUrl: response.url, status: response.status, location: response.headers.location,
    accessChallenge: response.headers['cf-mitigated'] === 'challenge' || response.headers['x-amzn-waf-action'] === 'challenge',
    html: Buffer.from(response.bodyBase64, 'base64').toString('utf8'),
  }
}

const terminalSurfaceError = (message, failures) => Object.assign(new Error(message), {
  abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false, ...failures,
})

const hasDeclaredCareerLink = (html) => {
  const document = readNativeDocument(html)
  return document.nodes(node => node.tag === 'a' && /current (?:opportunities|openings)/i.test(document.text(node))
    && URL.canParse(node.attrs.href, HOMEPAGE_URL) && new URL(node.attrs.href, HOMEPAGE_URL).href === CURRENT_OPPORTUNITIES_URL).length > 0
}

export const createMahanagarGasScraper = () => ({
  async run({ probeUrl = defaultProbeUrl, fetchImpl, signal, now = () => new Date() } = {}) {
    const receipts = []
    const readSurface = async (url, label) => {
      signal?.throwIfAborted()
      const response = await probeUrl(url, { fetchImpl, signal })
      signal?.throwIfAborted()
      const status = response?.status
      const finalUrl = response?.finalUrl
      const accessChallenge = response?.accessChallenge === true
        || /<title[^>]*>\s*Just a moment|\bcf-chl-|\bchallenge-platform\b/i.test(response?.html ?? '')
      if (accessChallenge || [401, 403, 406, 407, 429, 451].includes(status)) {
        throw terminalSurfaceError(`Mahanagar Gas ${label} access blocked at ${url}`, {
          failureKind: 'blocked_or_access_denied', status, accessChallenge, requestedUrl: url, finalUrl,
        })
      }
      if (response?.errorKind) {
        throw terminalSurfaceError(`Mahanagar Gas ${label} unavailable at ${url}`, {
          failureKind: 'network_or_timeout', errorKind: response.errorKind, requestedUrl: url,
        })
      }
      if (status !== 200 || finalUrl !== url || !isExpectedNoPublicJobsSurface(response)) {
        throw terminalSurfaceError(`Mahanagar Gas ${label} no longer matches the verified public surface: ${url}`, {
          failureKind: 'surface_drift_or_fail_closed', status, requestedUrl: url, finalUrl,
        })
      }
      receipts.push({ requestedUrl: url, finalUrl, status })
      return response.html
    }
    const homepage = await readSurface(HOMEPAGE_URL, 'official first-party root')
    const hasCurrentRoute = hasCurrentPublisherShell(homepage) || hasDeclaredCareerLink(homepage)
    if (hasCurrentRoute) await readSurface(CURRENT_OPPORTUNITIES_URL, 'public careers page')
    const surface = hasCurrentRoute ? CURRENT_OPPORTUNITIES_URL : HOMEPAGE_URL
    const jobs = []
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
      source: SOURCE, receipts, publisherUrl: HOMEPAGE_URL, currentOpportunitiesUrl: hasCurrentRoute ? surface : null,
      companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    } })
    return attachInventoryEvidence(jobs, {
      status: 'coverage-gap', surface, firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false,
      pagesFetched: receipts.length, reportedTotal: null, indiaFacetCount: null, verifiedAt: now(),
      reason: hasCurrentRoute ? 'public-current-opportunities-listing-unverified' : 'publisher-recruiting-scope-unverified',
    })
  },
})

export const run = async (options = {}) => createMahanagarGasScraper().run(options)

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
