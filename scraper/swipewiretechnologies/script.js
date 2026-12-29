import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

import SWIPEWIRE_TECHNOLOGIES_CATALOG from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = SWIPEWIRE_TECHNOLOGIES_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY_NAME = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn

export const hasOfficialCareersSignal = (html = '') => {
  const { titles } = activeHead(html)
  const doc = readNativeDocument(html)
  const headings = doc.nodes(node => node.tag === 'h1' && doc.text(node) === 'Seeking Excellent Opportunities?')
  const invitations = doc.nodes(node => ['p', 'h5'].includes(node.tag))
  return titles.length === 1 && titles[0] === OFFICIAL_BRAND_NAME && headings.length === 1
    && !doc.nodes(node => node.tag === 'base').length
    && invitations.some(node => /send us your portfolio at info@swipe-wire\.com to collaborate and partner with us for future projects/i.test(doc.text(node)))
}

export const hasNoStructuredJobListingsSignal = (html = '') => !(
  /\b(?:job-card|JobPosting|current openings)\b/i.test(String(html ?? ''))
  || /<a[^>]+href=["'][^"']*\/jobs\/[^"']*["'][^>]*>\s*Apply Now\s*<\/a>/i.test(String(html ?? ''))
)

const accessStatuses = new Set([401, 403, 406, 407, 423, 429, 451])
const deniedLocation = /\/(?:authwall|checkpoint|login|sign-in|signin|sso)(?:[/?#]|$)/i
const guardPublicResponse = fetchImpl => async (url, init) => {
  const response = await fetchImpl(url, init)
  if (accessStatuses.has(response.status) || isHttpAccessChallenge(response)
    || response.headers.get('x-vercel-mitigated') === 'challenge' || deniedLocation.test(response.headers.get('location') ?? '')) {
    await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
    throw firstPartyFailure(SOURCE, 'Public careers access is restricted', {
      status: response.status, requestedUrl: url, failureKind: 'blocked_or_access_denied', upstreamOutage: true,
    })
  }
  return response
}

function confirmPortfolioPage(html) {
  if (!hasOfficialCareersSignal(html)) {
    throw firstPartyFailure(SOURCE, 'The verified Swipewire Technologies careers page changed materially', { failureKind: 'source_identity_unverified' })
  }
  if (!hasNoStructuredJobListingsSignal(html)) {
    throw firstPartyFailure(SOURCE, 'Swipewire Technologies careers page now exposes structured public job listings', { failureKind: 'coverage_gap' })
  }
}

export const createSwipewireTechnologiesScraper = () => ({
  async run(options = {}) {
    const textOnly = Boolean(options.fetchText && !options.fetchPage && !options.fetchImpl)
    const transport = options.fetchImpl ?? (options.fetchPage || textOnly ? null : fetch)
    const reader = createFirstPartyDocumentReader({ ...options, fetchImpl: transport ? guardPublicResponse(transport) : undefined }, {
      source: SOURCE, urls: [CAREERS_URL],
    })
    try {
      const opening = await reader.read(CAREERS_URL)
      confirmPortfolioPage(opening.body)
      if (!textOnly) {
        const closing = await reader.read(CAREERS_URL)
        confirmPortfolioPage(closing.body)
        if (opening.sha256 !== closing.sha256) {
          throw firstPartyFailure(SOURCE, 'The opening and closing portfolio declarations changed', { failureKind: 'coverage_gap' })
        }
      }
      const now = typeof options.now === 'function' ? options.now() : options.now
      reader.check()
      const jobs = attachInventoryEvidence([], {
        status: 'coverage-gap', surface: CAREERS_URL, firstParty: !textOnly, listingComplete: false,
        lifecycleCleanupAllowed: false, pagesFetched: reader.stats().requests, reportedTotal: null, indiaFacetCount: null,
        verifiedAt: now ?? new Date().toISOString(),
        reason: 'Current Swipe Wire publication contains a general future-project portfolio invitation. Role records and company totals are unavailable.',
      })
      return attachSourceObservationEvidence(jobs, {
        source: SOURCE, recordKind: 'hiring-signals', observedRecordCount: 1, observedVacancyCount: 0,
        sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null,
      })
    } finally {
      reader.close()
    }
  },
})

export const run = async (options = {}) => createSwipewireTechnologiesScraper().run(options)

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
