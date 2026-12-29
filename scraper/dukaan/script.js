import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'dukaan'
export const COMPANY = 'Dukaan'
export const VERIFIED_ON = '2026-12-29'
export const HOMEPAGE_URL = 'https://mydukaan.io/about-us'
export const CURRENT_HOMEPAGE_URL = 'https://mydukaan.io/'
export const CURRENT_ABOUT_URL = 'https://mydukaan.io/about'
export const CAREERS_URL = 'https://wellfound.com/company/dukaan-app/jobs'
export const LEGACY_CAREERS_URL = 'https://angel.co/company/dukaan-app/jobs'

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/138.0.0.0 Safari/537.36'

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;|&#x27;/gi, "'")
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const defaultFetchText = (url, { signal, fetchImpl = globalThis.fetch } = {}) => fetchTextWithRetry(url, {
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  },
  label: SOURCE,
  attempts: 1,
  timeoutMs: 20000,
  signal,
  includeResponseMetadata: true,
  fetchImpl: (request, options) => fetchImpl(request, { ...options, redirect: 'manual', credentials: 'omit' }),
})

const waitForRead = (operation, signal) => new Promise((resolve, reject) => {
  let settled = false
  const finish = (failed, value) => {
    if (settled) return
    settled = true
    signal.removeEventListener('abort', abort)
    if (signal.aborted) reject(signal.reason)
    else if (failed) reject(value)
    else resolve(value)
  }
  const abort = () => finish(true, signal.reason)
  if (signal.aborted) return abort()
  signal.addEventListener('abort', abort, { once: true })
  Promise.resolve().then(() => { signal.throwIfAborted(); return operation() }).then(value => finish(false, value), error => finish(true, error))
})

export const hasOfficialCareersHandoffSignal = (html = '') => {
  const rawHtml = String(html ?? '')
  const text = normalizeWhitespace(rawHtml)

  return /<title>\s*About Us\s*\|\s*Dukaan\s*<\/title>/i.test(rawHtml)
    && /See yourself here\?/i.test(text)
    && /Join the Team!/i.test(text)
    && /Do our values resonate with you\?/i.test(text)
    && /See open positions/i.test(text)
    && /href=["']https:\/\/(?:angel\.co|wellfound\.com)\/company\/dukaan-app\/jobs["']/i.test(rawHtml)
}

export const hasEmptyJobsSurfaceSignal = (html = '') => {
  const text = normalizeWhitespace(html)

  return /View\s+0\s+jobs/i.test(text)
    && /Dukaan\s+hasn't\s+added\s+any\s+jobs\s+yet/i.test(text)
}

function currentPublisherPage(html, url, title) {
  const document = readNativeDocument(html)
  const titles = activeHead(html).titles
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const canonical = canonicals[0]?.attrs.href
  if (titles.length !== 1 || titles[0] !== title || canonicals.length !== 1
      || !canonical || !URL.canParse(canonical) || new URL(canonical).href !== url
      || document.nodes(node => node.tag === 'base').length) {
    throw Error('Dukaan current publisher title or canonical changed')
  }
  return document
}

function activeLinks(document, base) {
  return document.nodes(node => node.tag === 'a' && node.attrs.href && URL.canParse(node.attrs.href, base))
    .map(node => ({ url: new URL(node.attrs.href, base), label: document.text(node) }))
}

function hasHiringDeclaration(document, url) {
  return activeLinks(document, url).some(link =>
    /(?:^|\.)(?:wellfound\.com|angel\.co)$/.test(link.url.hostname)
    || /\/(?:jobs?|career[s]?|hiring|openings|apply)(?:\/|$)/i.test(link.url.pathname)
    || /\b(?:careers|open roles|open positions|view jobs|join the team|apply now)\b/i.test(link.label))
    || document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json'
      && /\bJobPosting\b/.test(node.raw || '')).length > 0
}

export const createDukaanScraper = () => ({
  async run(options = {}) {
    const caller = options.signal
    caller?.throwIfAborted()
    try {
    const injectedFetchText = options.fetchText
    caller?.throwIfAborted()
    const fetchText = injectedFetchText ?? ((url, { signal }) => defaultFetchText(url, { signal, fetchImpl: options.fetchImpl }))
    caller?.throwIfAborted()
    const signal = caller ? AbortSignal.any([caller, AbortSignal.timeout(60000)]) : AbortSignal.timeout(60000)
    const read = async url => {
      const page = await waitForRead(() => Reflect.apply(fetchText, undefined, [url, { signal }]), signal)
      signal.throwIfAborted()
      if (page && typeof page === 'object') {
        const status = page.status
        signal.throwIfAborted()
        if (Number.isInteger(status) && status >= 100 && status <= 599 && status !== 200) {
          throw Object.assign(Error(`Dukaan public HTTP ${status} for ${url}`), {
            code: 'DUKAAN_PUBLIC_HTTP', status, httpStatus: status, requestedUrl: url,
            responseUrl: null, abortRetries: true, softFailure: true, upstreamOutage: true,
            failureKind: [401, 403, 407, 429].includes(status) ? 'public_access_denied' : 'upstream_http_error',
            sourceScopeComplete: false, lifecycleCleanupAllowed: false,
          })
        }
        if (status !== 200 || page.url !== url) throw Error('Dukaan verified public response status or final URL changed')
      }
      const html = typeof page === 'string' ? page : page?.html
      if (typeof html !== 'string') throw Error('Dukaan incomplete public native response')
      return html
    }
    if (injectedFetchText == null) {
      const home = currentPublisherPage(await read(CURRENT_HOMEPAGE_URL), CURRENT_HOMEPAGE_URL, 'Dukaan — Your Online Store in Seconds')
      if (!activeLinks(home, CURRENT_HOMEPAGE_URL).some(link => link.url.href === CURRENT_ABOUT_URL && /^About(?:\s|$)/.test(link.label))) {
        throw Error('Dukaan current About declaration changed')
      }
      const about = currentPublisherPage(await read(CURRENT_ABOUT_URL), CURRENT_ABOUT_URL, 'About — Dukaan')
      signal.throwIfAborted()
      const hiring = hasHiringDeclaration(home, CURRENT_HOMEPAGE_URL) || hasHiringDeclaration(about, CURRENT_ABOUT_URL)
      return attachInventoryEvidence([], {
        status: 'coverage-gap', surface: CURRENT_ABOUT_URL, firstParty: true, listingComplete: false,
        pagesFetched: 2, reportedTotal: null, indiaFacetCount: null, verifiedAt: new Date().toISOString(),
        reason: hiring ? 'dukaan-current-hiring-declaration-requires-review' : 'dukaan-current-publisher-handoff-unavailable',
      })
    }
    const homepageHtml = await read(HOMEPAGE_URL)
    if (!hasOfficialCareersHandoffSignal(homepageHtml)) {
      throw new Error('Dukaan verified first-party careers handoff no longer matches the official public surface')
    }

    const jobsHtml = await read(CAREERS_URL)
    if (!hasEmptyJobsSurfaceSignal(jobsHtml)) {
      throw new Error('Dukaan verified empty jobs surface changed or now exposes public jobs')
    }
    return []
    } finally { caller?.throwIfAborted() }
  },
})

export const run = async (options = {}) => createDukaanScraper().run(options)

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
