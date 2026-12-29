import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ACULIFE_PROVIDER } from './catalog.js'
import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
const currentDir = path.dirname(fileURLToPath(import.meta.url))
export const SOURCE = ACULIFE_PROVIDER.source
export const COMPANY = ACULIFE_PROVIDER.companyName
export const VERIFIED_SURFACE_SUMMARY = ACULIFE_PROVIDER.verifiedSurfaceSummary
export const HOMEPAGE_URL = 'https://aculife.co.in/resource/home.aspx'
export const CAREER_PAGE_URL = ACULIFE_PROVIDER.companyCareerPage
// Historical probes retained for compatibility; they are not published vacancy routes.
export const NO_PUBLIC_JOB_ROUTE_URLS = [
  'https://www.aculife.co.in/careers', 'https://www.aculife.co.in/career',
  'https://www.aculife.co.in/jobs', 'https://www.aculife.co.in/openings',
  'https://www.aculife.co.in/current-openings', 'https://www.aculife.co.in/join-us',
  'https://www.aculife.co.in/work-with-us',
]
const normalizeWhitespace = value => String(value ?? '').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"')
  .replace(/&#39;|&apos;|&rsquo;/gi, "'").replace(/\s+/g, ' ').trim()
const matchesOfficialPage = (actual, expected) => {
  try {
    const a = new URL(actual), e = new URL(expected)
    return a.origin === e.origin && a.pathname.toLowerCase() === e.pathname.toLowerCase()
      && a.search === e.search && a.hash === e.hash
  } catch { return false }
}
const publisherFailure = (message, fields) => firstPartyFailure(SOURCE, message, { failureKind: 'coverage_gap', sourceScopeComplete: false, ...fields })

const defaultFetchPage = async (url, { signal, requestTimeoutMs, fetchImpl = globalThis.fetch }) => {
  signal?.throwIfAborted()
  const response = await boundedDeclaredPublicGet(url, { signal,
    timeoutMs: Math.max(1, Math.min(20000, Number(requestTimeoutMs) || 20000)),
    overflowError: publisherFailure('official response exceeded the body bound'),
    fetchImpl: async (input, init) => {
      const native = await fetchImpl(input, { ...init, credentials: 'omit', cache: 'no-store' })
      await requireNativeHttpResponse(native, input, { context: 'Aculife current public page', signal: init.signal, callerSignal: signal })
      if (native.redirected || !/^text\/html\b/i.test(native.headers.get('content-type') ?? '')) {
        await disposeResponseBody(native, { signal: init.signal, bestEffort: true })
        throw publisherFailure('the exact current HTML response changed', { status: native.status })
      }
      return native
    },
  })
  const bytes = Buffer.from(response.bodyBase64, 'base64')
  const html = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  if (activeHead(html).titles.some(title => /^(?:checking your browser|just a moment|forbidden|access denied|verify (?:that )?you are human)\b/i.test(title))) {
    throw publisherFailure('the public publisher returned an access interstitial', { status: response.status, accessChallenge: true,
      upstreamOutage: true, failureKind: 'blocked_or_access_denied' })
  }
  return { status: response.status, url: response.url, html,
    receipt: { url: response.url, status: response.status, bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex') } }
}
export const hasOfficialHomepageSignal = html => {
  const raw = String(html ?? ''), text = normalizeWhitespace(raw)
  return /Aculife Healthcare Private Limited/i.test(text) && /Health is Happiness/i.test(text)
    && /1 in every 6 IV fluids & diluents in India/i.test(text)
    && /corporate@aculife\.co\.in/i.test(raw) && /resource\/career\.aspx/i.test(raw)
}
export const hasOfficialCareerFormSignal = html => {
  const raw = String(html ?? ''), text = normalizeWhitespace(raw)
  const formTag = raw.match(/<form\b[^>]*>/i)?.[0] || ''
  const action = formTag.match(/\baction=["']([^"']+)["']/i)?.[1]
  return /Apply Here/i.test(text) && (/Apply via the form given below/i.test(text) || /We nurture and cultivate a sense/i.test(text))
    && /First name/i.test(text) && /Position you are applying for/i.test(text)
    && /Upload Resume/i.test(text) && /Years Of Experience/i.test(text)
    && /<input\b(?=[^>]*\bname=["']Position["'])(?=[^>]*\btype=["']text["'])[^>]*>/i.test(raw)
    && /\bmethod=["']post["']/i.test(formTag)
    && Boolean(action && matchesOfficialPage(new URL(action, CAREER_PAGE_URL).href, CAREER_PAGE_URL))
}
const hasNewJobsSurface = html => {
  const raw = String(html ?? '')
  if (/\bJobPosting\b|\bcurrent openings\b|\bopen positions?\b|\bjob openings?\b|\bvacancies\b|jobs\.lever\.co|greenhouse\.io|ashbyhq\.com|workable\.com|myworkdayjobs|darwinbox|zwayam|peoplestrong|successfactors/i.test(raw)) return true
  return [...raw.matchAll(/\b(?:href|src|data-src|action)\s*=\s*["']([^"']+)["']/gi)].some(match => {
    try {
      const url = new URL(match[1].replace(/&amp;/g, '&'), HOMEPAGE_URL)
      const hiring = /^(?:careers?|jobs?)\./i.test(url.hostname) || /(?:^|\/)(?:careers?|jobs?|openings?|current-openings|join-us|work-with-us)(?:\/|$)/i.test(url.pathname)
      return hiring && !matchesOfficialPage(url.href, CAREER_PAGE_URL)
    } catch { return false }
  })
}
export const isMissingPublicJobRoute = page => Number(page?.status) === 404
export const createAculifeScraper = () => ({
  async run({ fetchPage, fetchImpl, signal, requestTimeoutMs = 20000, now = () => new Date().toISOString() } = {}) {
    const request = { signal, requestTimeoutMs }
    const current = fetchPage === undefined
    const read = current ? url => defaultFetchPage(url, { ...request, fetchImpl }) : url => fetchPage(url, request)
    signal?.throwIfAborted()
    const homepage = await read(HOMEPAGE_URL)
    signal?.throwIfAborted()
    if (homepage.status !== 200) throw new Error('HTTP ' + homepage.status + ' for ' + HOMEPAGE_URL)
    if (!matchesOfficialPage(homepage.url, HOMEPAGE_URL) || !hasOfficialHomepageSignal(homepage.html)) throw new Error('Aculife verified official homepage authority changed')
    if (hasNewJobsSurface(homepage.html)) throw new Error('Aculife public jobs or hiring handoff surface changed')
    if (current && !readNativeDocument(homepage.html).nodes(node => node.tag === 'a' && node.attrs.href
      && URL.canParse(node.attrs.href, HOMEPAGE_URL) && matchesOfficialPage(new URL(node.attrs.href, HOMEPAGE_URL).href, CAREER_PAGE_URL)).length) {
      throw publisherFailure('the current homepage no longer declares the configured Careers page')
    }
    const career = await read(CAREER_PAGE_URL)
    signal?.throwIfAborted()
    if (career.status !== 200) throw new Error('HTTP ' + career.status + ' for ' + CAREER_PAGE_URL)
    if (!matchesOfficialPage(career.url, CAREER_PAGE_URL) || !hasOfficialCareerFormSignal(career.html)) throw new Error('Aculife verified first-party career form authority changed')
    if (hasNewJobsSurface(career.html)) throw new Error('Aculife public jobs or hiring handoff surface changed')
    const jobs = []
    if (current) {
      const audit = { source: SOURCE, recordKind: 'hiring-signals', observedRecordCount: 1, observedVacancyCount: 0,
        generalIntakeDeclared: true, responses: [homepage.receipt, career.receipt], sourceScopeComplete: false,
        companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false }
      attachSourceObservationEvidence(jobs, audit)
      Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    }
    return attachInventoryEvidence(jobs, {
      status: 'discovery-only', surface: CAREER_PAGE_URL, firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false,
      pagesFetched: 2, reportedTotal: null, indiaFacetCount: null, verifiedAt: now(),
      reason: 'first-party-general-application-form-does-not-enumerate-or-prove-active-vacancy-inventory',
    })
  },
})
export const run = (options = {}) => createAculifeScraper().run(options)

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
