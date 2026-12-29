import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

import { SHAZAM_NO_CATALOG as PROVIDER_METADATA } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const ACCESS_STATUSES = new Set([401, 403, 429, 451])
const CHALLENGE_TITLE = /<title[^>]*>\s*(?:Just a moment|Access denied|Attention required|Verify you are human)/i
const HTML_MIME = /^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i

export { PROVIDER_METADATA }
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl

function inspectBrandDocument(html) {
  const document = readNativeDocument(html)
  const { titles, metas } = activeHead(html)
  const [root] = document.nodes(node => node.tag === 'root')
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const ownershipFooter = document.nodes(node => node.tag === 'footer')
    .some(footer => document.text(footer).includes('Apple Inc. and its affiliates'))
  const brandMarker = metas.some(meta => meta.property === 'og:site_name' && meta.content === OFFICIAL_BRAND_NAME)
    || document.nodes(node => /^h[1-3]$/.test(node.tag)
      && document.text(node) === 'Find music, concerts and more with Shazam').length > 0
  const brandPublisherVerified = canonical.length === 1 && canonical[0].attrs.href === HOMEPAGE_URL
    && document.nodes(node => node.tag === 'base').length === 0 && brandMarker && ownershipFooter
  const exactRowTextObserved = [...titles, document.text(root)].some(text => text.toLowerCase().includes(COMPANY.toLowerCase()))
  return { brandPublisherVerified, exactRowTextObserved }
}

export const containsLiteralBacklogRow = (html = '') => inspectBrandDocument(html).exactRowTextObserved
export const hasVerifiedShazamBrandPageSignal = (html = '') => inspectBrandDocument(html).brandPublisherVerified

export const createShazamNoScraper = ({ now = () => new Date().toISOString() } = {}) => ({
  async run({ fetchImpl = globalThis.fetch, signal } = {}) {
    const page = await boundedDeclaredPublicGet(HOMEPAGE_URL, { signal, timeoutMs: 15000,
      overflowError: firstPartyFailure(SOURCE, 'Original publisher HTML exceeded its body budget'),
      fetchImpl: async (url, init) => {
        const response = await fetchImpl(url, { ...init, credentials: 'omit', cache: 'no-store', headers: {
          Accept: 'text/html,application/xhtml+xml;q=0.9',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36',
        } })
        if (HTML_MIME.test(response.headers.get('content-type') ?? '')) return response
        await response.body?.cancel()
        return { url: response.url, status: response.status, headers: response.headers, body: null }
      },
    })
    if (page.url !== HOMEPAGE_URL) throw firstPartyFailure(SOURCE, 'Configured publisher response changed destination')
    const html = Buffer.from(page.bodyBase64, 'base64').toString('utf8')
    const accessBoundary = ACCESS_STATUSES.has(page.status) || page.headers['cf-mitigated'] === 'challenge'
      || page.headers['x-amzn-waf-action'] === 'challenge' || CHALLENGE_TITLE.test(html)
    const readable = page.status === 200 && !accessBoundary && HTML_MIME.test(page.headers['content-type'] ?? '')
    const { brandPublisherVerified, exactRowTextObserved } = readable ? inspectBrandDocument(html)
      : { brandPublisherVerified: false, exactRowTextObserved: false }

    let reason = 'shazamno-exact-employer-identity-unverified'
    if (page.status !== 200 || accessBoundary) reason = 'shazamno-configured-publisher-http-' + page.status
    else if (exactRowTextObserved) reason = 'shazamno-exact-employer-identity-review-required'
    else if (!brandPublisherVerified) reason = 'shazamno-configured-publisher-identity-unverified'

    const jobs = []
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
      source: SOURCE, holdKind: 'employer_identity_unverified', exactRowClassification: PROVIDER_METADATA.exactRowClassification,
      surfaceStatus: page.status, accessBoundary, brandPublisherVerified, exactRowTextObserved, recruitingEmployerVerified: false,
      ...(accessBoundary ? { failureKind: 'blocked_or_access_denied' } : {}),
      sourceScopeComplete: false, lifecycleCleanupAllowed: false, companyGlobalTotal: null, companyIndiaTotal: null,
    } })
    return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: page.url, firstParty: false,
      listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 1, verifiedAt: now(), reason })
  },
})

export const run = async (options = {}) => createShazamNoScraper(options).run(options)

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
