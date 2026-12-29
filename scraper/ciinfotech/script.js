import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { disposeResponseBody, disposeResponseReader } from '../../scraper-support/shared/responseBodyDisposal.js'
import { ENTRY_URL, ROOT_URL, LISTING_URL, ROLE_URL, REVIEWED_JOBWP_CLIENT_URLS, retainedEntity, publisher, listing, client, role } from './currentNative20261129.js'

import { CI_INFOTECH_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = CI_INFOTECH_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const stripTags = (value = '') => String(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()

const unavailable = (reason, nativeCollectionEvidence, cause) => Object.assign(
  new Error('CI Infotech current inventory unavailable: ' + reason, { cause }), {
    code: 'CI_INFOTECH_NATIVE_INVENTORY_UNAVAILABLE', source: SOURCE, failureKind: 'source_inventory_unavailable',
    softFailure: true, upstreamOutage: false, abortRetries: true, sourceListingComplete: false,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false, companyIndiaTotal: null, companyGlobalTotal: null,
    nativeCollectionEvidence,
  },
)

export const hasOfficialOpeningsSignal = (html = '') => {
  const normalized = String(html).replace(/\s+/g, ' ')

  return normalized.includes('Current Tech Openings - CI Infotech Pvt. Ltd.')
    && normalized.includes('Current Openings')
    && normalized.includes('Find Job')
}

export const parseOpeningCards = (html = '') => {
  const jobs = []
  const articlePattern = /<article\b[^>]*class=["'][^"']*job-entry[^"']*["'][^>]*>([\s\S]*?)<\/article>/gi
  let articleMatch

  while ((articleMatch = articlePattern.exec(String(html)))) {
    const block = articleMatch[1]
    const titleMatch = block.match(/<h2[^>]*>\s*<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>\s*<\/h2>/i)
    const postedMatch = block.match(/<span[^>]*class=["'][^"']*posted[^"']*["'][^>]*>([\s\S]*?)<\/span>/i)
    const locationMatch = block.match(/<span[^>]*class=["'][^"']*location[^"']*["'][^>]*>([\s\S]*?)<\/span>/i)
    const jobTypeMatch = block.match(/<span[^>]*class=["'][^"']*job-type[^"']*["'][^>]*>([\s\S]*?)<\/span>/i)

    if (!titleMatch || !postedMatch || !locationMatch || !jobTypeMatch) {
      continue
    }

    jobs.push({
      title: stripTags(titleMatch[2]),
      location: stripTags(locationMatch[1]),
      postedAt: stripTags(postedMatch[1]),
      jobType: stripTags(jobTypeMatch[1]),
      detailUrl: new URL(titleMatch[1], CAREERS_URL).toString(),
    })
  }

  return jobs
}

export const createCiInfotechScraper = () => ({
  async run(options = {}) {
    const { signal, fetchImpl = globalThis.fetch, timeoutMs = 30000 } = options
    signal?.throwIfAborted()
    const audit = { source: SOURCE, recordKind: 'held-native-jobposting-observations', configuredEntryHttp: null,
      retainedResponses: [], sourceNativeRaw: [], observedNativeRoleCount: null, currentNativePublicationVerified: false,
      sourceScopeComplete: false, sourceListingComplete: false, companyIndiaTotal: null, companyGlobalTotal: null,
      lifecycleCleanupAllowed: false, applicationAuthorityQualified: false, applicationInteractions: 0,
      publisherCodeExecuted: false, credentialOriginalRetentionComplete: false }
    if (typeof options.fetchText === 'function' && !Object.hasOwn(options, 'fetchImpl')) {
      throw unavailable('The verified CI Infotech openings page requires original HTTP metadata; a text-only legacy callback cannot qualify publisher or vacancies', audit)
    }
    if (CAREERS_URL !== ENTRY_URL || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60000) {
      throw unavailable('Configured source or aggregate request bound changed', audit)
    }
    const controller = new AbortController()
    let timer, onAbort, requests = 0, aggregateBytes = 0, observedHttpError = null
    const aborted = new Promise((_, reject) => {
      onAbort = () => { controller.abort(signal.reason); reject(signal.reason) }
      signal?.addEventListener('abort', onAbort, { once: true })
      timer = setTimeout(() => {
        const error = unavailable('Aggregate source deadline exceeded', audit)
        controller.abort(error); reject(error)
      }, timeoutMs)
    })
    const collect = async () => {
      const read = async (url, allowConfigured404 = false) => {
        controller.signal.throwIfAborted()
        if (++requests > 5 || ![ENTRY_URL, ROOT_URL, LISTING_URL, ROLE_URL, ...REVIEWED_JOBWP_CLIENT_URLS].includes(url)) {
          throw unavailable('Unreviewed native request graph', audit)
        }
        const headers = [ENTRY_URL, ROOT_URL, LISTING_URL].includes(url)
          ? { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' }
          : { Accept: REVIEWED_JOBWP_CLIENT_URLS.includes(url) ? 'application/javascript' : 'text/html' }
        const response = await fetchImpl(url, { method: 'GET', redirect: 'manual', credentials: 'omit', signal: controller.signal, headers })
        controller.signal.throwIfAborted()
        if (!Number.isInteger(response.status) || response.status < 100 || response.status > 599) {
          throw unavailable('Original native HTTP status unavailable', audit)
        }
        if (isHttpAccessChallenge(response) || response.status !== 200 && !(allowConfigured404 && url === ENTRY_URL && response.status === 404)) {
          observedHttpError = Object.assign(buildHttpError(response, url), { source: SOURCE, sourceScopeComplete: false,
            sourceListingComplete: false, lifecycleCleanupAllowed: false, companyIndiaTotal: null, companyGlobalTotal: null,
            nativeCollectionEvidence: audit })
          try { await disposeResponseBody(response, { signal: controller.signal, bestEffort: true }) } catch { /* Preserve original HTTP and explicit caller priority. */ }
          throw observedHttpError
        }
        if (response.url !== url) throw unavailable('Original native final URL changed', audit)
        let body
        if (response.body?.getReader) {
          const reader = response.body.getReader(), chunks = []
          let bytes = 0
          const cancel = () => { void disposeResponseReader(reader, { bestEffort: true }).catch(() => {}) }
          controller.signal.addEventListener('abort', cancel, { once: true })
          try {
            while (true) {
              controller.signal.throwIfAborted()
              const { done, value } = await reader.read()
              controller.signal.throwIfAborted()
              if (done) break
              bytes += value.byteLength
              if (bytes > 5000000) { cancel(); throw unavailable('Native body exceeds bound', audit) }
              chunks.push(value)
            }
            body = Buffer.concat(chunks).toString('utf8')
          } finally {
            controller.signal.removeEventListener('abort', cancel)
            try { reader.releaseLock() } catch { /* An interrupted reader remains owned by bounded disposal. */ }
          }
        } else body = await response.text()
        controller.signal.throwIfAborted()
        if (typeof body !== 'string' || !body.trim() || Buffer.byteLength(body) > 5000000
          || (aggregateBytes += Buffer.byteLength(body)) > 20000000) throw unavailable('Native body missing or exceeds aggregate bound', audit)
        const page = retainedEntity({ url, status: response.status, responseUrl: response.url, body })
        audit.retainedResponses.push(page)
        return page
      }
      const configured = await read(ENTRY_URL, true)
      audit.configuredEntryHttp = { status: configured.status, httpStatus: configured.status, requestedUrl: ENTRY_URL,
        responseUrl: configured.responseUrl, receivedBodyBytes: configured.receivedBodyBytes,
        receivedBodySHA256: configured.receivedBodySHA256, retainedBodySHA256: configured.storedBodySHA256 }
      if (configured.status !== 404) throw unavailable('Configured publisher is no longer the reviewed current404 declaration', audit)
      publisher(configured)
      publisher(await read(ROOT_URL))
      audit.listingDeclaration = listing(await read(LISTING_URL))
      audit.reviewedNativeClient = client(await read(audit.listingDeclaration.nativeClientUrl))
      const observation = role(await read(audit.listingDeclaration.nativeRoleUrl))
      audit.sourceNativeRaw.push(observation); audit.observedNativeRoleCount = 1
      audit.currentNativePublicationVerified = observation.nativeIdentityBound
      throw unavailable(observation.nativeIdentityBound
        ? 'Current native role observed; country, canonical city and legal hiring employer remain unqualified'
        : 'Current native role identity ambiguous; complete native model and criteria retained under qualification holds', audit)
    }
    try {
      return await Promise.race([collect(), aborted])
    } catch (error) {
      if (signal?.aborted) throw signal.reason
      if (observedHttpError) throw observedHttpError
      if (error?.code === 'CI_INFOTECH_NATIVE_INVENTORY_UNAVAILABLE') throw error
      throw unavailable(error?.message || 'Native source unavailable', audit, error)
    } finally {
      clearTimeout(timer); signal?.removeEventListener('abort', onAbort); controller.abort()
    }
  },
})

export const run = async (options = {}) => createCiInfotechScraper().run(options)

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
