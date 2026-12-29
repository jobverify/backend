import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createCurrentDeclaredNativeRead } from '../../scraper-support/utils/currentDeclaredNativeRead.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { AIRTEL_DIGITAL_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = AIRTEL_DIGITAL_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const VERIFIED_AT = PROVIDER_METADATA.verifiedOn
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const SHARED_DARWINBOX_URL = PROVIDER_METADATA.sharedDarwinboxUrl
export const SHARED_CAREERS_API_URL = PROVIDER_METADATA.sharedCareersApiUrl

const BUNDLE_URL = 'https://careers.airtel.com/static/js/main.57023176.js'
const BUNDLE_SHA = '2f5f60a5cec00147aac474b1af8662be74a26753f07a2e8be9989346201a7062'

export const extractMainBundleUrl = (html = '') => {
  const document = readNativeDocument(html)
  if (document.nodes(node => node.tag === 'base').length) return null
  const candidates = document.nodes(node => node.tag === 'script' && node.attrs.src && URL.canParse(node.attrs.src, CAREERS_URL))
    .map(node => new URL(node.attrs.src, CAREERS_URL))
    .filter(url => url.origin === new URL(CAREERS_URL).origin && !url.username && !url.password && !url.search && !url.hash
      && /^\/static\/js\/main\.[a-f0-9]+\.js$/i.test(url.pathname))
  return candidates.length === 1 ? candidates[0].href : null
}

export const hasOfficialCareersShellSignal = (html = '') => {
  const document = readNativeDocument(html)
  const { titles, metas } = activeHead(html)
  const descriptions = metas.filter(meta => meta.name === 'description')
  const roots = document.nodes(node => node.tag === 'div' && node.attrs.id === 'root')
  return titles.length === 1 && titles[0] === 'Airtel Careers'
    && descriptions.length === 1 && descriptions[0].content === 'Airtel Careers'
    && roots.length === 1 && document.text(roots[0]) === ''
    && /<noscript>\s*You need to enable JavaScript to run this app\.\s*<\/noscript>/i.test(html)
    && extractMainBundleUrl(html) === BUNDLE_URL
}

export const hasDistinctAirtelDigitalSignal = (value = '') =>
  /airtel[\s-]?digital/i.test(String(value ?? ''))

export const hasVerifiedBundleSignal = (bundleText = '') => {
  const bundle = String(bundleText ?? '')
  return !hasDistinctAirtelDigitalSignal(bundle)
    && /"darwinboxURL":"https:\/\/airtel\.darwinbox\.in\/ms\/candidatev2\/main\/careers\/allJobs"/i.test(bundle)
    && /"apiUrl":"https:\/\/careersapi\.airtel\.com\/"/i.test(bundle)
}

export const hasSharedDarwinboxShellSignal = (html = '') => {
  const page = String(html ?? '')
  return /<base href="\/ms\/candidatev2\/">/i.test(page)
    && /https:\/\/challenges\.cloudflare\.com\/turnstile\/v0\/api\.js\?render=explicit/i.test(page)
    && /db-components\.esm\.js/i.test(page)
}

const need = (condition, message) => {
  if (!condition) throw firstPartyFailure(SOURCE, message, { failureKind: 'coverage_gap' })
}

const accessStatuses = new Set([401, 403, 406, 407, 423, 429, 451])
const protectedLocation = /\/(?:authwall|checkpoint|login|sign-in|signin|sso)(?:[/?#]|$)/i
const guardPublicResponse = fetchImpl => async (url, init) => {
  const response = await fetchImpl(url, { ...init, headers: { ...init.headers,
    Accept: url === BUNDLE_URL ? 'application/javascript,text/javascript' : 'text/html,application/xhtml+xml',
  } })
  if (accessStatuses.has(response.status) || isHttpAccessChallenge(response)
    || response.headers.get('x-vercel-mitigated') === 'challenge' || protectedLocation.test(response.headers.get('location') ?? '')) {
    await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
    throw firstPartyFailure(SOURCE, 'Public careers access is restricted', {
      requestedUrl: url, status: response.status, failureKind: 'blocked_or_access_denied', upstreamOutage: true,
    })
  }
  return response
}

export const createAirtelDigitalScraper = () => ({
  async run(options = {}) {
    const { fetchText, fetchImpl, signal, now } = options
    signal?.throwIfAborted()
    const legacyText = Boolean(fetchText && !fetchImpl)
    const reader = legacyText ? null : createCurrentDeclaredNativeRead(SOURCE, url => [CAREERS_URL, BUNDLE_URL].includes(url), {
      ...options, fetchImpl: guardPublicResponse(fetchImpl ?? fetch),
    })
    const read = async url => {
      if (reader) return reader.read(url)
      signal?.throwIfAborted()
      const originalText = await fetchText(url, { signal })
      signal?.throwIfAborted()
      return { originalText }
    }
    try {
      const opening = await read(CAREERS_URL)
      need(hasOfficialCareersShellSignal(opening.originalText), 'The verified Airtel careers shell changed')
      const bundle = await read(BUNDLE_URL)
      need(!hasDistinctAirtelDigitalSignal(bundle.originalText), 'A distinct Airtel Digital public surface requires dedicated verification')
      need(hasVerifiedBundleSignal(bundle.originalText), 'The verified Airtel careers bundle changed')

      if (reader) {
        need(/^text\/html(?:;|$)/i.test(opening.headers['content-type'] ?? '')
          && /^(?:application|text)\/javascript(?:;|$)/i.test(bundle.headers['content-type'] ?? '')
          && bundle.bodySHA256 === BUNDLE_SHA, 'The exact Airtel publisher response or reviewed bundle hash changed')
        const closing = await read(CAREERS_URL)
        need(closing.bodySHA256 === opening.bodySHA256 && /^text\/html(?:;|$)/i.test(closing.headers['content-type'] ?? ''),
          'The closing Airtel careers declaration changed')
      }

      const timestamp = typeof now === 'function' ? now() : now
      signal?.throwIfAborted()
      reader?.signal.throwIfAborted()
      return attachInventoryEvidence([], {
        status: 'coverage-gap', surface: CAREERS_URL, firstParty: false, listingComplete: false,
        lifecycleCleanupAllowed: false, pagesFetched: reader?.pages.length ?? 2, reportedTotal: null, indiaFacetCount: null,
        verifiedAt: timestamp ?? new Date().toISOString(),
        reason: 'The reviewed parent careers client identifies shared Airtel recruiting services. Airtel Digital role authority and company totals remain unknown.',
      })
    } catch (error) {
      signal?.throwIfAborted()
      throw error
    }
  },
})

export const run = async (options = {}) => createAirtelDigitalScraper().run(options)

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
