import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { QUBOLE_INDIA_CATALOG as PROVIDER_METADATA } from './catalog.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import {
  activeHead,
  activeIframeDeclarations,
  activeRecruitmentNavigationDeclarations,
  readNativeDocument,
} from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export { PROVIDER_METADATA }
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const PUBLIC_JOB_SIGNAL_PATTERNS = [
  /"@type"\s*:\s*"JobPosting"/i,
  /\bcurrent openings\b/i,
  /\bopen positions\b/i,
  /\bapply now\b/i,
  /jobs\.lever\.co/i,
  /boards\.greenhouse\.io/i,
  /job-boards\.greenhouse\.io/i,
  /myworkdayjobs/i,
  /workdayjobs/i,
  /smartrecruiters/i,
  /darwinbox/i,
  /peoplestrong/i,
  /ashbyhq\.com/i,
  /oraclecloud\.com\/hcmUI\/CandidateExperience/i,
  /oraclecloud\.com\/hcmRestApi\/resources\/latest\/recruitingCEJobRequisitions/i,
]
const RECRUITMENT_NAVIGATION = /\b(?:careers?|positions?|openings?|jobs?|vacancies|recruit(?:ment|ing)?|join (?:us|our team)|work with us)\b/i
const ACCESS_DENIAL_STATUSES = new Set([401, 402, 403, 406, 407, 429, 451])

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/\u00a0/g, ' ')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;/gi, '"')
  .replace(/&#39;|&apos;|&#x27;/gi, "'")
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')
  .replace(/\s+/g, ' ')
  .trim()

const stripTagsToText = (value) => normalizeWhitespace(
  String(value ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' '),
)

const normalizeUrlForComparison = (value) => {
  try {
    const url = new URL(String(value ?? ''))
    url.hash = ''

    let normalized = url.toString()
    if (normalized.endsWith('/')) {
      normalized = normalized.slice(0, -1)
    }

    return normalized
  } catch {
    return null
  }
}

const defaultFetchPage = async (url, { signal, maxResponseBytes, throwIfAborted }) => {
  throwIfAborted()
  const response = await fetch(url, {
    method: 'GET',
    signal,
    credentials: 'omit',
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
    redirect: 'manual',
  })
  throwIfAborted()
  const discardBody = () => {
    try { Promise.resolve(response.body?.cancel()).catch(() => {}) } catch {}
  }
  if (ACCESS_DENIAL_STATUSES.has(response.status) || isHttpAccessChallenge(response)) {
    const error = buildHttpError(response, url)
    error.message = 'Qubole India verified official careers page returned an access restriction. ' + error.message
    error.abortRetries = true
    discardBody()
    throw error
  }
  if (response.status !== 200 && response.status !== 404) {
    discardBody()
    return { status: response.status, url: response.url, html: '' }
  }
  if (!/text\/html|application\/xhtml\+xml/i.test(response.headers.get('content-type') || '')) {
    discardBody()
    throw new Error('Qubole India public careers read expected HTML')
  }

  const reader = response.body?.getReader()
  const chunks = []
  let bytes = 0
  let complete = false
  const cancel = () => { if (reader) Promise.resolve(reader.cancel()).catch(() => {}) }
  signal.addEventListener('abort', cancel, { once: true })
  try {
    while (reader) {
      throwIfAborted()
      const { done, value } = await reader.read()
      throwIfAborted()
      if (done) break
      bytes += value.byteLength
      if (bytes > maxResponseBytes) throw new Error('Qubole India public careers body byte limit exceeded')
      chunks.push(value)
    }
    complete = true
  } finally {
    signal.removeEventListener('abort', cancel)
    if (!complete) cancel()
    reader?.releaseLock()
  }

  return {
    status: response.status,
    url: response.url,
    html: Buffer.concat(chunks).toString('utf8'),
    fetchedAt: new Date().toISOString(),
  }
}

const boundedLimit = (value, fallback, maximum, name) => {
  const limit = value ?? fallback
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > maximum) {
    throw new Error(`Qubole India invalid ${name} limit`)
  }
  return limit
}

// Bound the first-party check, including its optional publisher confirmation.
// Race the whole operation so an injected transport cannot ignore cancellation.
const readWithDeadline = async (options, operation) => {
  const callerSignal = options.signal
  if (callerSignal?.aborted) throw callerSignal.reason
  const requestTimeoutMs = boundedLimit(options.requestTimeoutMs ?? options.timeoutMs, 10000, 20000, 'request deadline')
  const sourceTimeoutMs = boundedLimit(options.sourceTimeoutMs, 20000, 60000, 'source deadline')
  const maxResponseBytes = boundedLimit(options.maxResponseBytes, 2000000, 2000000, 'body byte')
  const maxRequests = boundedLimit(options.maxRequests, 2, Number.MAX_SAFE_INTEGER, 'request')
  const maxPages = boundedLimit(options.maxPages, 2, Number.MAX_SAFE_INTEGER, 'page')

  const duration = Math.min(requestTimeoutMs, sourceTimeoutMs)
  const deadline = performance.now() + duration
  const controller = new AbortController()
  const signal = callerSignal ? AbortSignal.any([callerSignal, controller.signal]) : controller.signal
  const timeoutError = new Error(`Qubole India ${sourceTimeoutMs < requestTimeoutMs ? 'source' : 'request'} deadline exceeded`)
  const throwIfAborted = () => {
    if (callerSignal?.aborted) throw callerSignal.reason
    if (performance.now() >= deadline && !controller.signal.aborted) controller.abort(timeoutError)
    signal.throwIfAborted()
  }
  const timer = setTimeout(() => controller.abort(timeoutError), duration)
  let onAbort
  try {
    const aborted = new Promise((_, reject) => {
      onAbort = () => reject(callerSignal?.aborted ? callerSignal.reason : signal.reason)
      signal.addEventListener('abort', onAbort, { once: true })
      if (signal.aborted) onAbort()
    })
    const pending = Promise.resolve().then(() => {
      throwIfAborted()
      return operation({ ...options, signal, maxResponseBytes, maxRequests, maxPages, requestTimeoutMs, sourceTimeoutMs, throwIfAborted })
    }).then(result => { throwIfAborted(); return result })
    return await Promise.race([pending, aborted])
  } finally {
    clearTimeout(timer)
    if (onAbort) signal.removeEventListener('abort', onAbort)
  }
}

export const extractOpenPositionsUrl = (html = '') => {
  const match = String(html ?? '').match(
    /<a\b[^>]*href=["']([^"']+)["'][^>]*>\s*View Open Positions\s*<\/a>/i,
  )

  return match?.[1] ?? null
}

export const pageExposesPublicJobListings = (html = '') => {
  const page = String(html ?? '')
  const doc = readNativeDocument(page)
  if (doc.nodes(node => ['a', 'area'].includes(node.tag) && node.attrs.href).some(node => (
    normalizeUrlForComparison(node.attrs.href) !== normalizeUrlForComparison(CAREERS_URL)
    && PUBLIC_JOB_SIGNAL_PATTERNS.some(pattern => pattern.test(`${node.attrs.href} ${doc.text(node)}`))
  ))) return true

  if (PUBLIC_JOB_SIGNAL_PATTERNS.some((pattern) => pattern.test(page))) {
    const openPositionsUrl = extractOpenPositionsUrl(page)
    if (!openPositionsUrl) return true

    return normalizeUrlForComparison(openPositionsUrl) !== normalizeUrlForComparison(CAREERS_URL)
  }

  const openPositionsUrl = extractOpenPositionsUrl(page)
  if (!openPositionsUrl) return false

  return normalizeUrlForComparison(openPositionsUrl) !== normalizeUrlForComparison(CAREERS_URL)
}

export const hasOfficialCareersPageSignal = (html = '') => {
  const page = String(html ?? '')
  const text = stripTagsToText(page)
  const openPositionsUrl = extractOpenPositionsUrl(page)

  return /<title>\s*Careers\s*\|\s*Open Job Opportunities at Qubole\s*<\/title>/i.test(page)
    && /Careers:\s*Check out our open career opportunities\./i.test(page)
    && /We are always hiring opportunistically for the best engineers at all of our locations\./i.test(page)
    && text.includes('View Open Positions')
    && normalizeUrlForComparison(openPositionsUrl) === normalizeUrlForComparison(CAREERS_URL)
}

const hasBrandedMissingCareersPage = (html) => {
  const document = readNativeDocument(html)
  const { titles, metas } = activeHead(html)
  return titles.length === 1 && titles[0] === 'Page not found - Qubole'
    && metas.some(meta => meta.property === 'og:site_name' && meta.content === OFFICIAL_BRAND_NAME)
    && document.nodes(node => node.tag === 'h1' && document.text(node) === 'Page Not Found').length === 1
    && document.nodes(node => node.tag === 'a' && node.attrs.href === '/'
      && document.hasClass(node, 'navbar-brand')).length === 1
}

const hasCurrentPublisherIdentity = (html) => {
  const document = readNativeDocument(html)
  const { titles, metas } = activeHead(html)
  const canonical = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return titles.length === 1 && /\bQubole\b/i.test(titles[0])
    && canonical.length === 1 && canonical[0].attrs.href === HOMEPAGE_URL
    && metas.some(meta => meta.property === 'og:site_name' && meta.content === OFFICIAL_BRAND_NAME)
    && metas.some(meta => meta.property === 'og:url' && meta.content === HOMEPAGE_URL)
}

const exposesRecruitmentNavigation = (html) => {
  const document = readNativeDocument(html)
  const links = document.nodes(node => ['a', 'area'].includes(node.tag) && node.attrs.href)
  return pageExposesPublicJobListings(html)
    || links.some(node => RECRUITMENT_NAVIGATION.test(node.attrs.href + ' ' + document.text(node)))
    || activeRecruitmentNavigationDeclarations(html).length > 0
    || activeIframeDeclarations(html).some(frame => RECRUITMENT_NAVIGATION.test(frame.href + ' ' + frame.label)
      || PUBLIC_JOB_SIGNAL_PATTERNS.some(pattern => pattern.test(frame.href)))
}

const assertPublicPage = (page) => {
  if (ACCESS_DENIAL_STATUSES.has(page.status)
    || activeHead(page.html ?? '').titles.some(title => /^(?:Access Denied|Just a Moment|Attention Required|Request Unsuccessful)\b/i.test(title))) {
    throw Object.assign(new Error('Qubole India public publisher returned an access restriction'), {
      status: page.status,
      abortRetries: true,
      softFailure: true,
      upstreamOutage: true,
      failureKind: 'blocked_or_access_denied',
    })
  }
}

export const createQuboleIndiaScraper = () => ({
  async run(options = {}) {
    const { fetchPage = defaultFetchPage } = options
    return readWithDeadline(options, async readOptions => {
      const read = async (url) => {
        const page = await fetchPage(url, readOptions)
        readOptions.throwIfAborted()
        if (Buffer.byteLength(String(page.html ?? ''), 'utf8') > readOptions.maxResponseBytes) {
          throw new Error('Qubole India public careers body byte limit exceeded')
        }
        assertPublicPage(page)
        return page
      }
      const careersPage = await read(CAREERS_URL)

      if (normalizeUrlForComparison(careersPage.url) !== normalizeUrlForComparison(CAREERS_URL)) {
        throw new Error('Qubole India verified official careers page no longer matches the known public surface')
      }

      if (careersPage.status === 404 && hasBrandedMissingCareersPage(careersPage.html)) {
        if (exposesRecruitmentNavigation(careersPage.html)) {
          throw new Error('Qubole India missing careers page now exposes public recruiting navigation')
        }
        if (readOptions.maxRequests < 2 || readOptions.maxPages < 2) {
          throw new Error('Qubole India public homepage confirmation exceeds the configured request or page limit')
        }
        const homepage = await read(HOMEPAGE_URL)
        if (homepage.status !== 200 || normalizeUrlForComparison(homepage.url) !== normalizeUrlForComparison(HOMEPAGE_URL)
          || !hasCurrentPublisherIdentity(homepage.html)) {
          throw new Error('Qubole India verified homepage no longer matches the known first-party publisher')
        }
        if (exposesRecruitmentNavigation(homepage.html)) {
          throw new Error('Qubole India homepage now appears to expose public recruiting navigation')
        }
        return attachInventoryEvidence([], {
          status: 'coverage-gap',
          surface: HOMEPAGE_URL,
          firstParty: true,
          listingComplete: false,
          lifecycleCleanupAllowed: false,
          pagesFetched: 2,
          reportedTotal: null,
          indiaFacetCount: null,
          verifiedAt: homepage.fetchedAt ?? null,
          reason: 'Official Qubole careers route returns a branded 404 and the verified publisher exposes no public recruiting handoff.',
        })
      }

      if (careersPage.status !== 200) {
        throw new Error('Qubole India verified official careers page no longer matches the known public surface')
      }
      if (pageExposesPublicJobListings(careersPage.html)) {
        throw new Error('Qubole India careers page now appears to expose public jobs')
      }

      if (!hasOfficialCareersPageSignal(careersPage.html)) {
        throw new Error('Qubole India verified official careers page no longer matches the known public surface')
      }

      return attachInventoryEvidence([], {
        status: 'discovery-only',
        surface: CAREERS_URL,
        firstParty: true,
        listingComplete: false,
        pagesFetched: 1,
        reportedTotal: null,
        indiaFacetCount: null,
        verifiedAt: careersPage.fetchedAt ?? null,
        reason: 'Official Qubole careers page self-loops its open positions link; no enumerable public inventory is published and native counts remain unknown.',
      })
    })
  },
})

export const run = async (options = {}) => createQuboleIndiaScraper().run(options)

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
