import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

import { LAVENDER_TECHNOLOGY_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = LAVENDER_TECHNOLOGY_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
const CONTACT_CLIENT_PATH = '/_next/static/chunks/app/contact/page-23978a4f5b3301e2.js'
export const CONTACT_CLIENT_URL = new URL(CONTACT_CLIENT_PATH, HOMEPAGE_URL).href
const CONTACT_CLIENT_SHA256 = 'b1d0fe8acbcea131d02c026427d6bce088df8e59e6a8636ab7699ad75fa4074f'

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const normalizeWhitespace = (value = '') => String(value)
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/\s+/g, ' ')
  .trim()

const hasHistoricalHomepageSignal = (html = '') => {
  const normalized = normalizeWhitespace(html)
  return normalized.includes('Home About Products Contact Get Quote')
    && normalized.includes('Expanding Horizons with Hybrid & Web Development')
    && normalized.includes('Alappuzha, Kerala, India')
    && normalized.includes('info@lavendertechnologies.com')
}

const hasCurrentContactShell = (html) => {
  const { titles, metas } = activeHead(html)
  const brand = PROVIDER_METADATA.officialBrandName
  const metadata = (property) => {
    const declarations = metas.filter(meta => meta.property === property)
    return declarations.length === 1 ? declarations[0].content : null
  }
  if (titles.length !== 1 || titles[0] !== brand || metadata('og:title') !== brand || metadata('og:site_name') !== brand
    || metadata('og:url') !== PROVIDER_METADATA.declaredOpenGraphSiteUrl || metadata('og:locale') !== 'en_IN') return false
  const document = readNativeDocument(html)
  const body = document.nodes(node => node.tag === 'body')
  const client = document.nodes(node => node.tag === 'script' && node.attrs.src === CONTACT_CLIENT_PATH
    && Object.hasOwn(node.attrs, 'async') && !Object.hasOwn(node.attrs, 'nomodule'))
  return document.nodes(node => node.tag === 'base').length === 0 && body.length === 1 && client.length === 1
    && document.text(body[0]) === 'Loading contact form...'
    && document.nodes(node => node.tag === 'a' && node.attrs.href).length === 0
}

export const hasTrustedHomepageSignal = (html = '') => hasCurrentContactShell(html) || hasHistoricalHomepageSignal(html)

export const hasPublicCareersSurface = (html = '') =>
  /(?:^|\W)(careers?|jobs?|join our team|work with us)(?:\W|$)/i.test(normalizeWhitespace(html))

const fail = (message, details = {}) => Object.assign(new Error(message), {
  abortRetries: true,
  failureKind: 'surface_drift_or_fail_closed',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  ...details,
})

const defaultFetchText = async (url, { fetchImpl = fetch, signal } = {}) => {
  const javascript = url === CONTACT_CLIENT_URL
  const response = await boundedDeclaredPublicGet(url, {
    signal,
    overflowError: fail('Lavender public response exceeds the read bound', { requestedUrl: url }),
    fetchImpl: (request, options) => fetchImpl(request, {
      ...options,
      credentials: 'omit',
      headers: { 'User-Agent': USER_AGENT, Accept: javascript ? 'application/javascript,text/javascript' : 'text/html,application/xhtml+xml' },
    }),
  })
  const body = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Buffer.from(response.bodyBase64, 'base64'))
  const details = { requestedUrl: url, finalUrl: response.url, status: response.status }
  if (response.headers['cf-mitigated'] === 'challenge' || response.headers['x-amzn-waf-action'] === 'challenge'
    || [401, 403, 406, 407, 429, 451].includes(response.status)
    || /<title[^>]*>\s*(?:Just a moment|Access Denied|Forbidden)\b/i.test(body)) {
    throw fail('Lavender public publisher access blocked', { ...details, failureKind: 'blocked_or_access_denied' })
  }
  if (response.status >= 500 || response.status === 408) {
    throw fail(`Lavender public publisher returned HTTP ${response.status}`, {
      ...details, failureKind: 'network_or_timeout', abortRetries: false,
    })
  }
  const mime = javascript ? /^(?:application|text)\/(?:x-)?javascript(?:;|$)/i : /^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i
  if (response.status !== 200 || response.url !== url || !mime.test(response.headers['content-type'] ?? '')) {
    throw fail('Lavender exact public publisher status, URL or representation changed', details)
  }
  return body
}

const coverageGap = (verifiedAt, pagesFetched, reason, audit = {}) => {
  const jobs = attachInventoryEvidence([], {
    status: 'coverage-gap', surface: HOMEPAGE_URL, firstParty: true, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched, verifiedAt, reason,
  })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    source: SOURCE, publisher: HOMEPAGE_URL, sourceScopeComplete: false,
    companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false, ...audit,
  } })
  return jobs
}

export const createLavenderTechnologyScraper = () => ({
  async run({ fetchImpl, signal, fetchText = (url) => defaultFetchText(url, { fetchImpl, signal }),
    now = () => new Date().toISOString() } = {}) {
    const homepageHtml = await fetchText(HOMEPAGE_URL)
    if (hasCurrentContactShell(homepageHtml)) {
      const client = await fetchText(CONTACT_CLIENT_URL)
      const digest = createHash('sha256').update(client).digest('hex')
      if (digest !== CONTACT_CLIENT_SHA256) throw fail('Lavender declared Contact client changed')
      return coverageGap(now(), 2, 'lavender-current-contact-client-recruitment-inventory-unverified', {
        brand: PROVIDER_METADATA.officialBrandName,
        contactClient: CONTACT_CLIENT_URL,
        contactLocation: PROVIDER_METADATA.officialContactLocation,
        declaredOpenGraphSiteUrl: PROVIDER_METADATA.declaredOpenGraphSiteUrl,
        openGraphSiteVerified: false,
      })
    }
    if (!hasHistoricalHomepageSignal(homepageHtml)) {
      throw fail('Lavender Technology verified homepage no longer matches the trusted exact-name contract')
    }

    if (hasPublicCareersSurface(homepageHtml)) {
      throw fail('Lavender Technology homepage no longer matches the verified no-careers fail-closed contract')
    }

    return coverageGap(now(), 1, 'lavender-historical-company-page-recruitment-inventory-unverified')
  },
})

export const run = async (options = {}) => createLavenderTechnologyScraper().run(options)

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
