import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'bacancytechnology'
export const COMPANY = 'Bacancy Technology'
export const JOBS_PAGE_URL = 'https://www.bacancytechnology.com/jobs/careers-apply.php'

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const normalizeText = (value = '') => String(value)
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

export const isVerifiedCloudflareBlock = ({ status, body, html }) => {
  const rawHtml = String(body ?? html ?? '')
  const normalized = normalizeText(rawHtml)

  return status === 403
    && /Attention Required!\s*\|\s*Cloudflare/i.test(rawHtml)
    && /Sorry,\s*you have been blocked/i.test(normalized)
    && /unable to access\s+bacancytechnology\.com/i.test(normalized)
}

const requireSuccessfulHttp = (page, url) => {
  if (!Number.isInteger(page?.status) || page.status < 100 || page.status > 599) {
    throw new Error('Bacancy original HTTP status unavailable')
  }
  if (page.status !== 200 || isHttpAccessChallenge(page)) {
    throw Object.assign(buildHttpError(page, url), {
      source: SOURCE, sourceListingComplete: false, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    })
  }
}

const defaultFetchPage = async (url, { signal } = {}) => {
  signal?.throwIfAborted()
  const requestSignal = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(15000)])
    : AbortSignal.timeout(15000)
  try {
    const response = await fetch(url, {
      signal: requestSignal,
      redirect: 'manual',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    })
    signal?.throwIfAborted()
    try { requireSuccessfulHttp(response, url) }
    catch (error) {
      try { await disposeResponseBody(response, { signal: requestSignal, bestEffort: true }) } catch { /* Preserve primary HTTP failure. */ }
      throw error
    }
    return { status: response.status, body: await response.text(), url: response.url, headers: response.headers }
  } finally { signal?.throwIfAborted() }
}

export const createBacancyTechnologyScraper = () => ({
  async run(options = {}) {
    const signal = options.signal
    try {
      signal?.throwIfAborted()
      const { fetchPage = defaultFetchPage } = options
      const page = await fetchPage(JOBS_PAGE_URL, { signal })
      signal?.throwIfAborted()
      requireSuccessfulHttp(page, JOBS_PAGE_URL)
      throw new Error(
        'The verified Cloudflare-blocked Bacancy jobs surface changed; keep this provider fail-closed until it is re-verified.',
      )
    } finally { signal?.throwIfAborted() }
  },
})

export const run = async (options = {}) => createBacancyTechnologyScraper(options).run(options)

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
