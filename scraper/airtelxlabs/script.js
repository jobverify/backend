import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { AIRTEL_X_LABS_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = AIRTEL_X_LABS_CATALOG.source
export const COMPANY = AIRTEL_X_LABS_CATALOG.companyName
export const BRANDED_HOMEPAGE_URL = AIRTEL_X_LABS_CATALOG.brandedHomepageUrl
export const CAREERS_HANDOFF_URL = AIRTEL_X_LABS_CATALOG.companyCareerPage
export const GENERIC_AIRTEL_CAREERS_URL = AIRTEL_X_LABS_CATALOG.parentCareersPage
export const VERIFIED_SURFACE_SUMMARY = AIRTEL_X_LABS_CATALOG.verifiedSurfaceSummary

export const NO_PUBLIC_BRANDED_ROUTE_URLS = [
  'https://www.airtelxlabs.com/careers',
  'https://www.airtelxlabs.com/jobs',
]
export const GENERIC_XLABS_ROUTE_URLS = [
  'https://www.airtel.in/careers/airtelxlabs/jobs',
  'https://www.airtel.in/careers/airtelxlabs/openings',
]

export const isMissingBrandedCareerRoute = (page) => Number(page?.status) === 404

export const hasBrandedHomepageSignal = (html = '') => {
  const document = readNativeDocument(html)
  const { titles } = activeHead(html)
  const frameSets = document.nodes(node => node.tag === 'frameset')
  const frames = document.nodes(node => node.tag === 'frame' || node.tag === 'iframe')
  return titles.length === 1 && titles[0].toLowerCase() === 'airtelxlabs' && frameSets.length === 1
    && frames.length === 1 && frames[0].tag === 'frame' && frameSets[0].children.includes(frames[0])
    && frames[0].attrs.src === CAREERS_HANDOFF_URL && !Object.hasOwn(frames[0].attrs, 'srcdoc')
    && !document.nodes(node => node.tag === 'base').length
}

export const hasGenericAirtelCareersSignal = (html) => {
  const rawHtml = String(html ?? '')
  const text = rawHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  const { titles } = activeHead(rawHtml)
  const fullShell = /careers at airtel/i.test(text) && /careersapi\.airtel\.com/i.test(rawHtml)
    && /airtel\.darwinbox\.in\/ms\/candidatev2\/main\/careers\/allJobs/i.test(rawHtml)
  const minimalShell = /You need to enable JavaScript to run this app\./i.test(text)
  return titles.length === 1 && titles[0] === 'Airtel Careers' && (fullShell || minimalShell)
    && !/\b(?:Airtel X Labs|airtelxlabs)\b/i.test(rawHtml)
}

const accessStatuses = new Set([401, 403, 406, 407, 423, 429, 451])
const protectedLocation = /\/(?:authwall|checkpoint|login|sign-in|signin|sso)(?:[/?#]|$)/i
const accessFailure = (url, status) => firstPartyFailure(SOURCE, 'Public careers access is restricted', {
  requestedUrl: url, status, failureKind: 'blocked_or_access_denied', upstreamOutage: true,
})

const guardPublicResponse = fetchImpl => async (url, init) => {
  const response = await fetchImpl(url, init)
  if (accessStatuses.has(response.status) || isHttpAccessChallenge(response)
    || response.headers.get('x-vercel-mitigated') === 'challenge' || protectedLocation.test(response.headers.get('location') ?? '')) {
    await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
    throw accessFailure(url, response.status)
  }
  return response
}

const requireBrandedHomepage = (page, html) => {
  if (page?.status !== 200 || (page.url ?? page.finalUrl) !== BRANDED_HOMEPAGE_URL || !hasBrandedHomepageSignal(html)) {
    throw firstPartyFailure(SOURCE, 'The verified branded homepage no longer matches the known public surface', {
      failureKind: 'source_identity_unverified',
    })
  }
}

const requireGenericHandoff = (page, html) => {
  if (page?.status !== 200 || (page.url ?? page.finalUrl) !== GENERIC_AIRTEL_CAREERS_URL || !hasGenericAirtelCareersSignal(html)) {
    throw firstPartyFailure(SOURCE, 'The verified Airtel careers handoff no longer matches the known public surface', { failureKind: 'coverage_gap' })
  }
}

export const createAirtelXLabsScraper = () => ({
  async run(options = {}) {
    const { fetchPage, fetchImpl, signal, now } = options
    const legacyPage = Boolean(fetchPage && !fetchImpl)
    const reader = legacyPage ? null : createFirstPartyDocumentReader({ ...options, fetchImpl: guardPublicResponse(fetchImpl ?? fetch) }, {
      source: SOURCE, urls: [BRANDED_HOMEPAGE_URL, CAREERS_HANDOFF_URL, GENERIC_AIRTEL_CAREERS_URL],
      redirects: { [CAREERS_HANDOFF_URL]: GENERIC_AIRTEL_CAREERS_URL },
    })
    let requestedUrl = null
    const read = async url => {
      signal?.throwIfAborted()
      requestedUrl = url
      if (reader) return reader.read(url)
      const page = await fetchPage(url, { signal })
      signal?.throwIfAborted()
      if (accessStatuses.has(Number(page?.status))) throw accessFailure(url, Number(page.status))
      return page
    }
    const readChain = async () => {
      const branded = await read(BRANDED_HOMEPAGE_URL)
      requireBrandedHomepage(branded, branded.body)
      const handoff = await read(CAREERS_HANDOFF_URL)
      if (handoff.status !== 301 || handoff.declaredTarget !== GENERIC_AIRTEL_CAREERS_URL) {
        throw firstPartyFailure(SOURCE, 'The exact registered careers redirect changed', { failureKind: 'coverage_gap' })
      }
      const parent = await read(handoff.declaredTarget)
      requireGenericHandoff(parent, parent.body)
      return { brandedHash: branded.sha256, parentHash: parent.sha256 }
    }
    try {
      if (reader) {
        const opening = await readChain()
        const closing = await readChain()
        if (opening.brandedHash !== closing.brandedHash || opening.parentHash !== closing.parentHash) {
          throw firstPartyFailure(SOURCE, 'The opening and closing public declarations changed', { failureKind: 'coverage_gap' })
        }
      } else {
        const branded = await read(BRANDED_HOMEPAGE_URL)
        requireBrandedHomepage(branded, branded?.html)
        const handoff = await read(CAREERS_HANDOFF_URL)
        requireGenericHandoff(handoff, handoff?.html)
      }
      const timestamp = typeof now === 'function' ? now() : now
      signal?.throwIfAborted()
      reader?.check()
      const evidence = reader?.stats()
      const jobs = attachInventoryEvidence([], {
        status: 'coverage-gap', surface: CAREERS_HANDOFF_URL, firstParty: false, listingComplete: false,
        lifecycleCleanupAllowed: false, pagesFetched: evidence?.requests ?? 2, reportedTotal: null, indiaFacetCount: null,
        verifiedAt: timestamp ?? new Date().toISOString(),
        reason: 'The registered X Labs frame leads to the generic Airtel publisher. X Labs role authority and totals remain unknown.',
      })
      if (evidence) Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
        source: SOURCE, publicRequestReceipts: evidence.receipts, openingClosingMatched: true,
        declaredRedirect: { requestedUrl: CAREERS_HANDOFF_URL, status: 301, target: GENERIC_AIRTEL_CAREERS_URL },
        companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
      }, configurable: true })
      return jobs
    } catch (error) {
      signal?.throwIfAborted()
      const code = error?.code ?? error?.cause?.code
      if (code === 'UND_ERR_CONNECT_TIMEOUT') {
        throw firstPartyFailure(SOURCE, 'Exact careers connection timed out', {
          cause: error, code, transportCode: code, requestedUrl, abortRetries: false,
          failureKind: 'network_or_timeout', upstreamOutage: true, sourceScopeComplete: false,
        })
      }
      throw error
    } finally {
      reader?.close()
    }
  },
})

export const run = async (options = {}) => createAirtelXLabsScraper().run(options)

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
