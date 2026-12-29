import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'ihxprivatelimited'
export const COMPANY = 'IHX Private Limited'
export const HOMEPAGE_URL = 'https://www.ihx.in/'
export const VERIFIED_LINKEDIN_JOBS_URL = 'https://www.linkedin.com/company/ihx-india/jobs/'

const OFFICIAL_SIGNALS = [
  'Home - IHX Private Limited.',
  'IHX Private Limited.',
  'Transform the Way You Manage Healthcare',
  'Build the Digital Backbone of Healthcare Insurance',
  'At IHX, every platform decision impacts real-world healthcare journeys.',
  'A Perfios Company',
]

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&#39;|&apos;|&rsquo;/gi, "'")
  .replace(/&quot;/gi, '"')
  .replace(/&amp;/gi, '&')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const toAbsoluteUrl = (value, baseUrl = HOMEPAGE_URL) => {
  if (!value) return null

  try {
    return new URL(value, baseUrl).toString()
  } catch {
    return null
  }
}

const isFirstPartyUrl = (value) => {
  try {
    const url = new URL(value)
    return url.hostname === 'www.ihx.in' || url.hostname === 'ihx.in'
  } catch {
    return false
  }
}

export const hasOfficialHomepageSignal = (html) => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)

  return OFFICIAL_SIGNALS.every((signal) => normalized.includes(signal))
    && /<link[^>]+rel=["']canonical["'][^>]+href=["']https:\/\/www\.ihx\.in\/["']/i.test(rawHtml)
    && /"@type":"Organization"/.test(rawHtml)
    && /"name":"IHX Private Limited\."/.test(rawHtml)
    && /id="careers"/i.test(rawHtml)
}

export const extractExploreOpportunitiesUrl = (html) => {
  for (const match of String(html ?? '').matchAll(/<a[^>]+href="([^"]+)"[^>]*>\s*Explore Opportunities\s*<\/a>/gi)) {
    const absoluteUrl = toAbsoluteUrl(match[1])
    if (absoluteUrl) {
      return absoluteUrl
    }
  }

  return null
}

export const pageExposesFirstPartyJobRecords = (html) => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml).toLowerCase()

  for (const match of rawHtml.matchAll(/<a[^>]+href="([^"]+)"[^>]*>/gi)) {
    const absoluteUrl = toAbsoluteUrl(match[1])
    if (!absoluteUrl || !isFirstPartyUrl(absoluteUrl)) continue

    const url = new URL(absoluteUrl)
    if (url.hash === '#careers' || url.hash === '#contact-us') continue
    if (url.pathname === '/' && !url.search) continue

    if (/\/(careers?|jobs?|openings?)(\/|$)/i.test(url.pathname)) {
      return true
    }
  }

  return normalized.includes('current openings')
    || normalized.includes('open positions')
    || normalized.includes('job openings')
    || normalized.includes('open roles')
}

const publisherFailure = (message, fields) => firstPartyFailure(SOURCE, message, {
  failureKind: 'coverage_gap', sourceScopeComplete: false, ...fields,
})

async function readCurrentPublication({ signal, fetchImpl = globalThis.fetch }) {
  let page
  try {
    page = await boundedDeclaredPublicGet(HOMEPAGE_URL, { signal,
      overflowError: publisherFailure('configured homepage exceeded the public response bound'),
      fetchImpl: async (url, init) => {
        const response = await fetchImpl(url, { ...init, credentials: 'omit', cache: 'no-store' })
        await requireNativeHttpResponse(response, url, { context: 'IHX configured public homepage', signal: init.signal, callerSignal: signal })
        if (response.redirected || !/^text\/html\b/i.test(response.headers.get('content-type') ?? '')) {
          await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
          throw publisherFailure('configured homepage lost its exact HTML identity', { status: response.status })
        }
        return response
      },
    })
  } catch (error) {
    signal?.throwIfAborted()
    if (error instanceof Error) {
      error.abortRetries = true
      if (!error.failureKind && (error.name === 'TimeoutError' || error.message === 'fetch failed')) {
        Object.assign(error, { failureKind: 'network_or_timeout', softFailure: true, sourceScopeComplete: false,
          lifecycleCleanupAllowed: false })
      }
    }
    throw error
  }

  const bytes = Buffer.from(page.bodyBase64, 'base64')
  const html = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  const titles = activeHead(html).titles
  if (titles.some(title => /^(?:checking your browser|just a moment|forbidden|access denied|verify (?:that )?you are human)\b/i.test(title))) {
    throw publisherFailure('configured homepage returned an access interstitial', { status: page.status,
      accessChallenge: true, upstreamOutage: true, failureKind: 'blocked_or_access_denied' })
  }
  const doc = readNativeDocument(html)
  const canonicals = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const sections = doc.nodes(node => node.tag === 'section' && node.attrs.id === 'careers')
  if (!hasOfficialHomepageSignal(html) || titles.length !== 1 || titles[0] !== 'Home - IHX Private Limited.'
    || canonicals.length !== 1 || canonicals[0].attrs.href !== HOMEPAGE_URL || sections.length !== 1
    || doc.nodes(node => node.tag === 'base').length) {
    throw publisherFailure('current publisher or Careers section identity changed')
  }

  const isHandoff = (node, document) => node.tag === 'a' && document.text(node) === 'Explore Opportunities'
  const handoffs = doc.nodes(node => isHandoff(node, doc), sections[0])
  const visible = readVisibleNativeDocument(html)
  const visibleHandoffs = visible.nodes(node => isHandoff(node, visible))
  if (handoffs.length !== 1 || handoffs[0].attrs.href !== VERIFIED_LINKEDIN_JOBS_URL
    || visibleHandoffs.length !== 1 || visibleHandoffs[0].attrs.href !== VERIFIED_LINKEDIN_JOBS_URL
    || pageExposesFirstPartyJobRecords(html)) {
    throw publisherFailure('the authored hiring declaration or vacancy scope changed')
  }

  const jobs = []
  const audit = { source: SOURCE, recordKind: 'hiring-signals', observedRecordCount: 1, observedVacancyCount: 0,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false, companyIndiaTotal: null, companyGlobalTotal: null,
    declaredRecruitingLink: { url: VERIFIED_LINKEDIN_JOBS_URL, label: 'Explore Opportunities' },
    response: { url: page.url, status: page.status, bodyComplete: true, bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex') } }
  attachSourceObservationEvidence(jobs, audit)
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
  attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: HOMEPAGE_URL, firstParty: true,
    listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 1, reportedTotal: null, indiaFacetCount: null,
    reason: 'The configured IHX Careers section declares a LinkedIn recruiting link. India and company vacancy counts remain unknown.' })
  signal?.throwIfAborted()
  return jobs
}

export const createIhxPrivateLimitedScraper = () => ({
  async run({ fetchText, fetchImpl, signal } = {}) {
    if (fetchText === undefined) return readCurrentPublication({ fetchImpl, signal })

    const homepageHtml = await fetchText(HOMEPAGE_URL)
    if (!hasOfficialHomepageSignal(homepageHtml)) {
      throw new Error('IHX Private Limited homepage no longer matches the verified official careers surface')
    }
    if (extractExploreOpportunitiesUrl(homepageHtml) !== VERIFIED_LINKEDIN_JOBS_URL) {
      throw new Error('IHX Private Limited careers section no longer links to the verified LinkedIn handoff')
    }
    if (pageExposesFirstPartyJobRecords(homepageHtml)) {
      throw new Error('IHX Private Limited first-party public job records now appear on the verified official site')
    }
    return []
  },
})

export const run = async (options = {}) => createIhxPrivateLimitedScraper().run(options)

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
