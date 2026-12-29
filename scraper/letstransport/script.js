import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { normalizeInventoryEvidence, attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { document } from '../../scraper-support/shared/rmkNativePairHtml.js'
import { PROFILE_URL, LISTING_URL, exactEmployer, extractNativeCards, verifyProfile, extractNativeDetail } from './native.js'
export { extractNativeCards } from './native.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'letstransport'
export const COMPANY = 'LetsTransport'
export const FIRST_PARTY_ROOT_URL = 'https://letstransport.in/we-are-hiring/'
const terminalStatuses = new Set([401, 402, 403, 406, 407, 429, 451, 999])

export const createLetsTransportScraper = () => ({
  async run({ fetchImpl = globalThis.fetch, timeoutMs = 60000, signal, now = () => new Date().toISOString(), maxJobs } = {}) {
    let pagesFetched = 0
    const controller = new AbortController()
    const gap = (reason, cause) => Object.assign(new Error(`LetsTransport coverage gap: ${reason}`, { cause }), {
      code: 'LETSTRANSPORT_COVERAGE_GAP', sourceListingComplete: false,
      sourceScopeComplete: false, lifecycleCleanupAllowed: false,
      inventoryEvidence: normalizeInventoryEvidence({ status: 'coverage-gap', surface: FIRST_PARTY_ROOT_URL,
        firstParty: false, listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched, reportedTotal: null, indiaFacetCount: null,
        verifiedAt: new Date().toISOString(), reason }),
    })
    signal?.throwIfAborted()
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 120000) throw gap('Invalid aggregate timeout')
    const scrapedAt = now()
    if (!Number.isFinite(Date.parse(scrapedAt)) || maxJobs != null && (!Number.isInteger(maxJobs) || maxJobs < 1)) throw gap('Invalid verification date or job cap')
    let timer, onAbort
    const cancelled = new Promise((_, reject) => {
      timer = setTimeout(() => { controller.abort(); reject(gap('Aggregate fetch/body timeout')) }, timeoutMs)
      onAbort = () => { controller.abort(signal.reason); reject(signal.reason) }
      signal?.addEventListener('abort', onAbort, { once: true })
    })
    try {
      return await Promise.race([cancelled, (async () => {
        const read = async url => {
          const response = await fetchImpl(url, { method: 'GET', signal: controller.signal,
            redirect: 'manual', credentials: 'omit', headers: { accept: 'text/html' } })
          if (controller.signal.aborted) {
            if (response) void disposeResponseBody(response, { bestEffort: true }).catch(() => {})
            controller.signal.throwIfAborted()
          }
          pagesFetched++
          const status = response?.status
          const location = response?.headers?.get?.('location')
          const challenged = Boolean(response && isHttpAccessChallenge(response))
          const accountRedirect = location && URL.canParse(location, url)
            && /^\/(?:authwall|login|checkpoint|uas\/login)(?:\/|$)/i.test(new URL(location, url).pathname)
          const accessError = () => Object.assign(gap(`Native recruitment access held at HTTP ${status ?? 'unknown'}`), {
            status, requestUrl: url, retryAfter: response?.headers?.get?.('retry-after') ?? null,
            accessChallenge: challenged, abortRetries: true, terminalNativeAccess: true,
          })
          if (terminalStatuses.has(status) || challenged || accountRedirect) {
            void disposeResponseBody(response, { bestEffort: true }).catch(() => {})
            throw accessError()
          }
          if (status !== 200 || response.url !== url) {
            if (response) void disposeResponseBody(response, { bestEffort: true }).catch(() => {})
            throw gap(`Native recruitment HTTP ${status ?? 'unknown'} or redirect identity unavailable`)
          }
          let body
          if (response.body?.getReader) {
            const reader = response.body.getReader(), chunks = []
            let bytes = 0, ended = false
            const cancel = () => { Promise.resolve(reader.cancel()).catch(() => {}) }
            controller.signal.addEventListener('abort', cancel, { once: true })
            try {
              for (;;) {
                const part = await reader.read()
                controller.signal.throwIfAborted()
                if (part.done) { ended = true; break }
                bytes += part.value.byteLength
                if (bytes > 5 * 1024 * 1024) throw gap('Native body exceeds byte bound')
                chunks.push(Buffer.from(part.value))
              }
              body = Buffer.concat(chunks).toString('utf8')
            } finally {
              controller.signal.removeEventListener('abort', cancel)
              if (!ended) cancel()
              try { reader.releaseLock() } catch {}
            }
          } else body = await response.text()
          controller.signal.throwIfAborted()
          if (typeof body !== 'string' || !body.trim() || Buffer.byteLength(body, 'utf8') > 5 * 1024 * 1024) throw gap('Official careers body unavailable or oversized')
          if (/<title[^>]*>\s*(?:just a moment|request blocked|access denied|attention required|linkedin login|sign in)|\b(?:_cf_chl_opt|challenge-running|challenge-form)\b/i.test(body.slice(0, 18000))) {
            throw Object.assign(accessError(), { accessChallenge: true })
          }
          return body
        }
        const page = document(await read(FIRST_PARTY_ROOT_URL))
        if (!page.text(page.root).includes('recruitment@letstransport.team')) throw gap('Official recruitment surface changed')
        if (!page.nodes(n => n.tag === 'a' && (() => { try { return exactEmployer(n.attrs.href) } catch { return false } })()).length) throw gap('Resume-email recruitment surface lacks verified employer-publisher handoff')
        verifyProfile(await read(PROFILE_URL))
        const cards = extractNativeCards(await read(LISTING_URL)), jobs = [], detailGaps = []
        let accessHold
        for (const card of cards) {
          try {
            const detail = extractNativeDetail(await read(card.url), card, scrapedAt)
            if (detail) jobs.push({ ...detail, source: SOURCE, company: COMPANY, scrapedAt,
              companyCareerPage: FIRST_PARTY_ROOT_URL, atsPlatform: 'linkedin-employer-internship-subset' })
          } catch (error) {
            controller.signal.throwIfAborted()
            detailGaps.push(`${card.id}: ${error.message}`)
            if (error.terminalNativeAccess) { accessHold = error; break }
          }
        }
        if (!accessHold) {
          try {
            if (JSON.stringify(cards) !== JSON.stringify(extractNativeCards(await read(LISTING_URL)))) throw gap('Employer listing changed during traversal')
          } catch (error) {
            if (!error.terminalNativeAccess) throw error
            accessHold = error
            detailGaps.push(error.message)
          }
        }
        if (accessHold && !jobs.length) throw Object.assign(accessHold, { observedNativeCardCount: cards.length })
        if (!jobs.length) throw gap('No independently active India internship verified; full employer inventory unknown')
        return attachInventoryEvidence(jobs.slice(0, maxJobs), { status: 'coverage-gap', surface: LISTING_URL,
          firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched, reportedTotal: null, indiaFacetCount: null,
          verifiedAt: scrapedAt, reason: 'The exact LinkedIn employer profile and reciprocal domain were verified. Individually verified India internships are reported with partial scope. Wider vacancy totals and external application destinations remain unknown.' + (detailGaps.length ? ` Detail coverage gaps: ${detailGaps.join(' | ')}` : '') })
      })()])
    } catch (error) {
      controller.abort()
      if (signal?.aborted) throw signal.reason
      if (error?.code === 'LETSTRANSPORT_COVERAGE_GAP') throw error
      throw gap('Official recruitment transport/body unavailable', error)
    } finally {
      controller.abort()
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    }
  },
})

export const run = async (options = {}) => createLetsTransportScraper().run(options)

const isDirectExecution = process.argv[1]
  ?.replaceAll('\\', '/')
  .endsWith('/scraper/letstransport/script.js')

if (isDirectExecution) {
  const jobs = await run()
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')

  if (isDryRun) saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
