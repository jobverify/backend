import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { disposeResponseBody, disposeResponseReader } from '../../scraper-support/shared/responseBodyDisposal.js'

import GREAVES_ELECTRIC_MOBILITY_CATALOG from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const PUBLIC_JOB_PATTERNS = [
  /\bcurrent openings\b/i,
  /\bjob openings\b/i,
  /\bapply now\b/i,
  /jobdetails\/\d+/i,
  /applyjob\/\d+/i,
]

export const PROVIDER_METADATA = GREAVES_ELECTRIC_MOBILITY_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary
export const CAREERS_PAGE_URL = PROVIDER_METADATA.companyCareerPage
export const OFFICIAL_CAREERS_HANDOFF_URL = PROVIDER_METADATA.officialCareersHandoffUrl

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&#039;|&#39;|&apos;|&rsquo;|&#x27;/gi, "'")
  .replace(/&quot;/gi, '"')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const matchesExpectedUrl = (value, expected) => {
  try {
    return new URL(value).href === new URL(expected).href
  } catch {
    return false
  }
}

export const pageExposesPublicJobListings = (html = '') =>
  PUBLIC_JOB_PATTERNS.some((pattern) => pattern.test(String(html ?? '')))

export const extractOfficialKekaHandoffUrl = (html = '') => {
  const match = String(html ?? '').match(/https:\/\/peopleatgems\.kekahire\.com\/?/i)
  if (!match?.[0]) return null
  return match[0].endsWith('/') ? match[0] : `${match[0]}/`
}

export const hasOfficialCareersSignal = (html = '') => {
  const page = String(html ?? '')
  const normalized = normalizeWhitespace(page)

  return /<title>\s*Careers - Greaves Electric Mobility\s*<\/title>/i.test(page)
    && normalized.includes("We take charge of an electric future for all. If you're one of us, join our squad.")
    && normalized.includes('Hello Technovators, explore opportunities in Design, Technology, Sales, and many more interesting functions.')
    && normalized.includes('customersupport@greaveselectricmobility.com')
    && normalized.includes('Greaves Electric Mobility Limited')
    && extractOfficialKekaHandoffUrl(page) === OFFICIAL_CAREERS_HANDOFF_URL
}

export const isExpectedVerificationFailure = (error) => {
  const message = String(error?.message ?? '')
  const causeCode = String(error?.cause?.code ?? '')
  const causeMessage = String(error?.cause?.message ?? '')
  const combined = `${message} ${causeCode} ${causeMessage}`

  return /UND_ERR_CONNECT_TIMEOUT/i.test(combined)
    || /Connect Timeout Error/i.test(combined)
    || /Could not establish trust relationship for the SSL\/TLS secure channel/i.test(combined)
    || /DEPTH_ZERO_SELF_SIGNED_CERT/i.test(combined)
    || /self-signed certificate/i.test(combined)
    || /certificate has expired/i.test(combined)
}

export const createGreavesElectricMobilityScraper = () => ({
  async run({ fetchPage, fetchImpl = globalThis.fetch, signal, timeoutMs = 30000 } = {}) {
    signal?.throwIfAborted()
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60000) throw RangeError('Invalid Greaves Electric Mobility source deadline')
    const controller = new AbortController(), sourceNativeRaw = []
    let currentFirstPartyPublisherVerified = false, nativeHandoffHttpStatus = null, observedHttpError, timer, onAbort
    const scope = () => ({sourceScopeComplete:false, sourceListingComplete:false, lifecycleCleanupAllowed:false, companyIndiaTotal:null, companyGlobalTotal:null, abortRetries:true})
    const audit = () => ({source:SOURCE, currentFirstPartyPublisherVerified, nativeHandoffHttpStatus, sourceNativeRaw, observedVacancyCount:null,
      country:null, legalHiringEmployer:null, fullRoleCriteria:null, companyIndiaTotal:null, companyGlobalTotal:null,
      sourceScopeComplete:false, lifecycleCleanupAllowed:false, applicationRequests:0, publisherProgramsExecuted:false})
    const unavailable = (message, cause) => Object.assign(new Error(message, cause === undefined ? undefined : {cause}), scope(), {
      code:'GREAVES_ELECTRIC_MOBILITY_INVENTORY_UNAVAILABLE', failureKind:'source_inventory_unavailable', softFailure:true,
      nativeCollectionEvidence:audit(),
    })
    const changed = url => Object.assign(new Error('The verified Greaves Electric Mobility ' + (url === CAREERS_PAGE_URL ? 'careers page changed materially' : 'Keka handoff changed materially')), scope(), {nativeCollectionEvidence:audit()})
    const aborted = new Promise((_, reject) => {
      onAbort = () => {controller.abort(signal.reason); reject(signal.reason)}
      signal?.addEventListener('abort', onAbort, {once:true})
      timer = setTimeout(() => {const error=unavailable('Greaves Electric Mobility source deadline exceeded'); controller.abort(error); reject(error)}, timeoutMs)
    })
    const check = () => {signal?.throwIfAborted(); controller.signal.throwIfAborted()}
    const collect = async () => {
      const read = async url => {
        check()
        const options = {method:'GET', redirect:'manual', credentials:'omit', signal:controller.signal,
          headers:{'User-Agent':USER_AGENT, Accept:'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'}}
        const response = await (fetchPage ? fetchPage(url, options) : fetchImpl(url, options))
        const cleanup = async () => {if (!fetchPage) try {await disposeResponseBody(response, {signal:controller.signal, bestEffort:true})} catch { /* Primary status or caller reason wins. */ }}
        if (controller.signal.aborted) {await cleanup(); check()}
        if (!Number.isInteger(response?.status) || response.status < 100 || response.status > 599) {await cleanup(); throw unavailable('Greaves Electric Mobility original HTTP status unavailable')}
        if (url === OFFICIAL_CAREERS_HANDOFF_URL) nativeHandoffHttpStatus = response.status
        const metadata = {status:response.status, url:response.url, headers:new Headers(response.headers ?? {})}
        if (response.status !== 200 || isHttpAccessChallenge(metadata)) {
          observedHttpError = Object.assign(buildHttpError(metadata, url), scope(), {nativeCollectionEvidence:audit()})
          await cleanup(); throw observedHttpError
        }
        if (!matchesExpectedUrl(response.url, url)) {await cleanup(); throw changed(url)}
        let html
        if (fetchPage) html = response.html
        else if (response.body?.getReader) {
          const reader = response.body.getReader(), chunks = [];let size = 0
          const cancel = () => {void disposeResponseReader(reader, {signal:controller.signal, bestEffort:true}).catch(() => {})}
          controller.signal.addEventListener('abort', cancel, {once:true})
          try {
            for (;;) {
              check();const value = await reader.read();check();if (value.done) break
              if (!(value.value instanceof Uint8Array)) throw unavailable('Greaves Electric Mobility native body chunk unavailable')
              size += value.value.byteLength
              if (size > 2 * 1024 * 1024) throw unavailable('Greaves Electric Mobility native body exceeds bound')
              chunks.push(Buffer.from(value.value))
            }
            html = Buffer.concat(chunks).toString('utf8')
          } catch (error) {
            try {await disposeResponseReader(reader, {signal:controller.signal, bestEffort:true})} catch { /* Keep body failure. */ }
            throw error
          } finally {controller.signal.removeEventListener('abort', cancel); reader.releaseLock()}
        } else html = await response.text()
        check()
        if (typeof html !== 'string' || !html.trim() || Buffer.byteLength(html) > 2 * 1024 * 1024) throw unavailable('Greaves Electric Mobility native HTML missing or exceeds bound')
        sourceNativeRaw.push({url, status:response.status, responseURL:response.url, html, bodySHA256:createHash('sha256').update(html).digest('hex')})
        return {status:response.status, url:response.url, html}
      }
      const careersPage = await read(CAREERS_PAGE_URL)
      if (!hasOfficialCareersSignal(careersPage.html)) throw changed(CAREERS_PAGE_URL)
      if (extractOfficialKekaHandoffUrl(careersPage.html) !== OFFICIAL_CAREERS_HANDOFF_URL) throw changed(OFFICIAL_CAREERS_HANDOFF_URL)
      currentFirstPartyPublisherVerified = true
      const handoffPage = await read(OFFICIAL_CAREERS_HANDOFF_URL)
      if (pageExposesPublicJobListings(handoffPage.html)) throw Object.assign(new Error('The verified Greaves Electric Mobility Keka handoff now appears to expose public jobs'), scope(), {nativeCollectionEvidence:audit()})
      throw unavailable('The verified Greaves Electric Mobility Keka handoff requires re-verification')
    }
    try {return await Promise.race([collect(), aborted])}
    catch (error) {
      if (signal?.aborted) throw signal.reason
      if (observedHttpError) throw observedHttpError
      if (error?.nativeCollectionEvidence) throw error
      throw unavailable('Greaves Electric Mobility current native inventory unavailable', error)
    } finally {clearTimeout(timer); signal?.removeEventListener('abort', onAbort); controller.abort()}
  },
})

export const run = async (options = {}) => createGreavesElectricMobilityScraper(options).run(options)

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
