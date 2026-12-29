import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeIframeDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { fetchTextWithRetry, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { ALLYIS_INDIA_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = ALLYIS_INDIA_CATALOG.source
export const CAREERS_URL = ALLYIS_INDIA_CATALOG.companyCareerPage
export const EMBEDDED_JOBS_URL = ALLYIS_INDIA_CATALOG.embeddedJobsUrl

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

export const hasOfficialCareersSignal = (html = '') => {
  const document = readNativeDocument(html)
  const headings = document.nodes(node => /^h[1-6]$/.test(node.tag)).map(document.text)
  const hasBrand = document.nodes(node => ['p', 'span', 'address', 'div'].includes(node.tag))
    .some(node => document.text(node).includes('TechM Allyis'))
  const frames = activeIframeDeclarations(html)
  return headings.includes('Join Our Team') && headings.includes('Jobs at Allyis, India') && hasBrand
    && !document.nodes(node => node.tag === 'base').length
    && frames.filter(frame => frame.href === EMBEDDED_JOBS_URL).length === 1
}

const accessStatuses = new Set([401, 403, 406, 407, 423, 429, 451])
const protectedLocation = /\/(?:authwall|checkpoint|login|sign-in|signin|sso)(?:[/?#]|$)/i
const defaultFetchPage = (url, { signal, fetchImpl = fetch } = {}) => fetchTextWithRetry(url, {
  signal,
  redirect: 'manual',
  credentials: 'omit',
  includeResponseMetadata: true,
  fetchImpl: async (requested, init) => {
    const response = await fetchImpl(requested, init)
    if (accessStatuses.has(response.status) || isHttpAccessChallenge(response)
      || response.headers.get('x-vercel-mitigated') === 'challenge' || protectedLocation.test(response.headers.get('location') ?? '')) {
      await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
      throw Object.assign(new Error('Allyis India public access is restricted'), {
        status: response.status, requestedUrl: requested, softFailure: true, upstreamOutage: true,
        failureKind: 'blocked_or_access_denied', abortRetries: true, lifecycleCleanupAllowed: false,
      })
    }
    return response
  },
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  },
  label: SOURCE,
  timeoutMs: 15000,
})

export const createAllyisIndiaScraper = () => ({
  async run({ fetchPage, fetchImpl, signal } = {}) {
    const read = async url => {
      signal?.throwIfAborted()
      const page = await (fetchPage ? fetchPage(url, { signal }) : defaultFetchPage(url, { signal, fetchImpl }))
      signal?.throwIfAborted()
      return page
    }
    const careersPage = await read(CAREERS_URL)
    if (careersPage?.status !== 200 || careersPage.url !== CAREERS_URL || !hasOfficialCareersSignal(careersPage.html)) {
      throw new Error('The verified Allyis India careers page no longer matches the pinned first-party surface')
    }

    let iframePage
    try {
      iframePage = await read(EMBEDDED_JOBS_URL)
    } catch (error) {
      signal?.throwIfAborted()
      if (!fetchPage && error?.code === 'UND_ERR_CONNECT_TIMEOUT') {
        Object.assign(error, {
          requestedUrl: EMBEDDED_JOBS_URL, softFailure: true, upstreamOutage: true,
          failureKind: 'network_or_timeout', lifecycleCleanupAllowed: false, sourceScopeComplete: false,
          sourceAudit: {
            source: SOURCE,
            publicResponses: [{ requestedUrl: CAREERS_URL, finalUrl: careersPage.url, status: careersPage.status }],
            declaredIframeUrl: EMBEDDED_JOBS_URL,
            transportFailure: { requestedUrl: EMBEDDED_JOBS_URL, code: error.code },
            lifecycleCleanupAllowed: false, sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null,
          },
        })
      }
      throw error
    }
    if (iframePage?.status === 200 && iframePage.url === EMBEDDED_JOBS_URL) {
      throw new Error('Allyis India embedded jobs host is reachable again and requires a real scraper upgrade')
    }
    throw new Error('Allyis India embedded jobs host changed materially and requires manual review')
  },
})

export const run = async (options = {}) => createAllyisIndiaScraper().run(options)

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
