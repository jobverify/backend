import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

export const SOURCE = 'snowplowanalytics'
export const COMPANY = 'Snowplow Analytics'
export const CAREERS_URL = 'https://jobs.abven.com/companies/snowplow-analytics/jobs/98614161-forward-deployed-engineer-applied-ai'
export const ABVEN_ROOT_URL = 'https://jobs.abven.com/'
export const ABVEN_DIRECTORY_URL = 'https://jobs.abven.com/companies'
export const ABVEN_NOT_FOUND_URL = 'https://jobs.abven.com/not-found'
export const DISPOSITION = 'runtime-runtime-unresolved'
export const VERIFIED_ON = '2026-12-29'
export const VERIFIED_SURFACE_SUMMARY = 'The registered Abven role redirects to a public HTTP 404 page. The separately configured Abven root redirects to its portfolio directory, which declares the same terminal page. The original role is unavailable, and employer vacancy totals remain unverified with lifecycle cleanup disabled.'

const deniedStatuses = new Set([401, 403, 406, 407, 423, 429, 451])
const connectionErrors = new Set(['ECONNRESET', 'ECONNREFUSED', 'UND_ERR_CONNECT_TIMEOUT', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN'])
const accessPath = /\/(?:authwall|checkpoint|login|sign-in|signin|sso)(?:[/?#]|$)/i
const challengeTitle = /<title[^>]*>\s*(?:Just a moment|Access Denied|Forbidden|Verify You Are Human|Attention Required)\b/i

const fail = (message, fields = {}) => Object.assign(new Error(`${COMPANY} Abven portfolio: ${message}`), {
  abortRetries: true,
  softFailure: true,
  failureKind: 'surface_drift_or_fail_closed',
  sourceScopeComplete: false,
  lifecycleCleanupAllowed: false,
  ...fields,
})

const readExact = async (url, fetchImpl, signal) => {
  const packet = await boundedDeclaredPublicGet(url, {
    signal,
    overflowError: fail('public response exceeded its byte bound', { requestedUrl: url }),
    fetchImpl: async (request, options) => {
      const response = await fetchImpl(request, { ...options, credentials: 'omit', cache: 'no-store', headers: {
        Accept: 'text/html,application/xhtml+xml', 'User-Agent': 'Mozilla/5.0 (compatible; Jobverify scraper)',
      } })
      const location = response.headers.get('location')
      const access = deniedStatuses.has(response.status) || isHttpAccessChallenge(response)
        || response.headers.get('x-vercel-mitigated') === 'challenge' || accessPath.test(location ?? '')
      if (access || response.url !== url) {
        void response.body?.cancel().catch(() => {})
        throw fail(access ? 'public access restricted' : 'exact public response URL changed', {
          status: response.status, httpStatus: response.status, requestedUrl: url, responseUrl: response.url,
          failureKind: access ? 'blocked_or_access_denied' : 'surface_drift_or_fail_closed',
        })
      }
      return response
    },
  })
  const html = Buffer.from(packet.bodyBase64, 'base64').toString('utf8')
  if (challengeTitle.test(html)) throw fail('public access restricted', {
    status: packet.status, httpStatus: packet.status, requestedUrl: url, failureKind: 'blocked_or_access_denied',
  })
  const location = packet.headers.location
  return { url, status: packet.status, location: location ?? null,
    declaredTarget: location && URL.canParse(location, url) ? new URL(location, url).href : null }
}

const requireRedirect = (receipt, expected) => {
  if (receipt.status !== 302 || receipt.declaredTarget !== expected) throw fail('declared route changed', {
    status: receipt.status, requestedUrl: receipt.url, declaredTarget: receipt.declaredTarget,
  })
}

const gone = (receipt) => [404, 410].includes(receipt.status)
const readPortfolio = async (read, roleTerminal, callerSignal) => {
  const receipts = []
  let requested = ABVEN_ROOT_URL
  try {
    const root = await read(requested)
    receipts.push(root)
    requireRedirect(root, ABVEN_DIRECTORY_URL)
    requested = ABVEN_DIRECTORY_URL
    const directory = await read(requested)
    receipts.push(directory)
    requireRedirect(directory, ABVEN_NOT_FOUND_URL)
    requested = ABVEN_NOT_FOUND_URL
    const terminal = roleTerminal.url === requested ? roleTerminal : await read(requested)
    if (!gone(terminal)) throw fail('declared portfolio directory terminal changed', { status: terminal.status, requestedUrl: requested })
    return { receipts, terminal }
  } catch (error) {
    callerSignal?.throwIfAborted()
    const code = error.cause?.code ?? error.code
    if (!connectionErrors.has(code) && error.name !== 'TimeoutError') throw error
    return { receipts, transportFailure: { requestedUrl: requested, code: code ?? error.name } }
  }
}

export const run = async ({ fetchImpl = fetch, signal, now = () => new Date().toISOString() } = {}) => {
  signal?.throwIfAborted()
  const deadline = AbortSignal.timeout(50000)
  const combined = signal ? AbortSignal.any([signal, deadline]) : deadline
  let pagesFetched = 0
  const read = async url => {
    const receipt = await readExact(url, fetchImpl, combined)
    pagesFetched += 1
    return receipt
  }
  const opening = await read(CAREERS_URL)
  let terminal = opening
  if (!gone(opening)) {
    requireRedirect(opening, ABVEN_NOT_FOUND_URL)
    terminal = await read(ABVEN_NOT_FOUND_URL)
    if (!gone(terminal)) throw fail('declared role terminal changed', { status: terminal.status, requestedUrl: terminal.url })
  }
  const portfolio = await readPortfolio(read, terminal, combined)
  const closing = await read(CAREERS_URL)
  if (closing.status !== opening.status || closing.declaredTarget !== opening.declaredTarget) {
    throw fail('registered role response changed during closing', { status: closing.status, requestedUrl: closing.url })
  }

  const jobs = attachInventoryEvidence([], { status: 'coverage-gap', surface: CAREERS_URL, firstParty: false,
    listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched, verifiedAt: now(),
    reason: 'registered-abven-portfolio-role-unavailable-employer-inventory-unverified' })
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
    publisher: 'Abven', registeredRole: { opening, terminal, closing }, portfolio,
    sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false,
  } })
  return jobs
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
