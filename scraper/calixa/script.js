import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { runRemainingRecruitmentBatchSource } from '../../scraper-support/utils/remainingRecruitmentBatch20261103.js'

export const SOURCE = "calixa"
export const COMPANY = "Calixa"
export const CAREERS_URL = "https://www.calixa.io/"
export const DISPOSITION = 'runtime-verified-recruitment'
export const VERIFIED_ON = null
export const VERIFIED_SURFACE_SUMMARY = 'Current extraction is implemented; complete and empty company inventories remain unverified.'

const unrelatedRedirect = 'https://www.queensbookfestival.nyc/'
const failure = message => firstPartyFailure(SOURCE, message, { failureKind: 'coverage_gap', sourceScopeComplete: false })

export const run = async (options = {}) => {
  if (options.fetchPage || options.fetchJson) return runRemainingRecruitmentBatchSource(SOURCE, options)

  const { fetchImpl = globalThis.fetch, signal } = options
  const receipt = { url: CAREERS_URL, status: null, bodyComplete: false }
  const audit = { source: SOURCE, responses: [receipt], sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    companyIndiaTotal: null, companyGlobalTotal: null }
  try {
    await boundedDeclaredPublicGet(CAREERS_URL, { signal, overflowError: failure('configured homepage exceeded the public response bound'),
      fetchImpl: async (url, init) => {
        const response = await fetchImpl(url, { ...init, credentials: 'omit', cache: 'no-store' })
        Object.assign(receipt, { status: response.status, responseUrl: response.url })
        if (response.status === 301 && response.url === url && !response.redirected
          && response.headers.get('location') === unrelatedRedirect && !isHttpAccessChallenge(response)) {
          receipt.location = unrelatedRedirect
          await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
          return { url: response.url, status: response.status, headers: response.headers, body: null }
        }

        await requireNativeHttpResponse(response, url, { context: 'Calixa configured public homepage', signal: init.signal, callerSignal: signal })
        await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
        throw failure('the reviewed configured homepage response changed')
      },
    })
    const jobs = []
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: CAREERS_URL, firstParty: false,
      pagesFetched: 0, listingComplete: false, lifecycleCleanupAllowed: false, reportedTotal: null, indiaFacetCount: null,
      reason: 'The configured Calixa homepage redirects to a different publisher. Calixa vacancy totals remain unknown.' })
    signal?.throwIfAborted()
    return jobs
  } catch (error) {
    signal?.throwIfAborted()
    if (error instanceof Error) {
      error.abortRetries = true
      Object.defineProperty(error, 'nativeCollectionEvidence', { value: audit, configurable: true })
    }
    throw error
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
