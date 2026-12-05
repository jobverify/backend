import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'dukaan'
export const COMPANY = 'Dukaan'
export const VERIFIED_ON = '2026-08-02'
export const HOMEPAGE_URL = 'https://mydukaan.io/about-us'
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

const defaultFetchText = (url, { signal } = {}) => fetchTextWithRetry(url, {
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  },
  label: SOURCE,
  timeoutMs: 20000,
  signal,
  includeResponseMetadata: true,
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

export const createDukaanScraper = () => ({
  async run(options = {}) {
    const caller = options.signal
    caller?.throwIfAborted()
    try {
    const fetchText = options.fetchText ?? defaultFetchText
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
