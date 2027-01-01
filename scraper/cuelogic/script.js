import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { extractSearchSummary } from '../altimetrik/script.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { CUELOGIC_CATALOG as PROVIDER_METADATA, MERGER } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const CAREER_SOURCE = 'CAREERSITE'
const PAGE_SIZE = 10
const currentOrigin = new URL(PROVIDER_METADATA.boardUrl).origin
const boardOrigins = new Set([currentOrigin, 'https://ltimindtree.ripplehire.com'])

export { PROVIDER_METADATA }
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary
export const SEARCH_TERM = 'Cuelogic'

export const buildSearchUrl = (origin = currentOrigin) => new URL('/candidate/candidatejobsearch', origin).href

function readIndiaHandoff(html) {
  const doc = readNativeDocument(html)
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  if (canonical.length !== 1 || canonical[0].attrs.href !== CAREERS_URL
    || doc.nodes(node => node.tag === 'title' && /\bLTM Careers\b/.test(node.raw)).length !== 1) {
    throw new Error('Cuelogic successor careers identity changed')
  }
  const boards = new Set()
  for (const link of doc.nodes(node => node.tag === 'a' && /^(?:\d+\s+)?India$/.test(doc.text(node)))) {
    let url
    try { url = new URL(link.attrs.href, CAREERS_URL) } catch { continue }
    if (boardOrigins.has(url.origin) && !url.username && !url.password
      && url.pathname === '/candidate/' && url.hash === '#list/geo=India'
      && url.searchParams.size === 3 && url.searchParams.get('source') === CAREER_SOURCE
      && url.searchParams.get('lang') === 'en' && /^[A-Za-z0-9_-]+$/.test(url.searchParams.get('token') ?? '')) {
      boards.add(url.href)
    }
  }
  if (boards.size !== 1) throw new Error('Cuelogic successor India careers handoff is missing or ambiguous')
  return new URL([...boards][0])
}

const defaultFetchText = async (url, { method, headers, body, signal, fresh }) => {
  const timeout = AbortSignal.timeout(20000)
  const response = await fetch(url, {
    method, body, redirect: 'manual', credentials: 'omit',
    headers: { Accept: method === 'POST' ? 'application/xml,text/xml,*/*' : 'text/html', ...headers },
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    ...(fresh ? { cache: 'no-store' } : {}),
  })
  if (!response.ok || response.url !== url) {
    await response.body?.cancel().catch(() => {})
    throw Object.assign(new Error('Cuelogic successor request failed at ' + url), { status: response.status })
  }
  return response.text()
}

function readPage(xml) {
  if (!/^\s*(?:<\?xml[^>]*\?>\s*)?<JobPageVO>[\s\S]*<\/JobPageVO>\s*$/.test(xml)
    || [...xml.matchAll(/<totalJobCount>\d+<\/totalJobCount>/g)].length !== 1
    || [...xml.matchAll(/<startJobIndex>0<\/startJobIndex>/g)].length !== 1
    || [...xml.matchAll(/<maxJobSize>10<\/maxJobSize>/g)].length !== 1) {
    throw new Error('Cuelogic parent board search response changed')
  }
  const summary = extractSearchSummary(xml)
  if (summary.startJobIndex !== 0 || summary.pageSize !== PAGE_SIZE
    || !Number.isSafeInteger(summary.totalJobCount) || summary.totalJobCount < 0) {
    throw new Error('Cuelogic parent board search response is incomplete')
  }
  const rows = [...xml.matchAll(/<jobVoList>\s*<jobSeq>(\d+)<\/jobSeq>/gi)].map(row => row[1])
  if (rows.length !== Math.min(PAGE_SIZE, summary.totalJobCount) || new Set(rows).size !== rows.length) {
    throw new Error('Cuelogic parent board search result count is incomplete')
  }
  return summary.totalJobCount
}

export const createCuelogicScraper = ({ now: defaultNow = () => new Date().toISOString() } = {}) => ({
  async run({ fetchText = defaultFetchText, signal, now = defaultNow } = {}) {
    signal?.throwIfAborted()
    const board = readIndiaHandoff(await fetchText(CAREERS_URL, { method: 'GET', signal }))
    const searchUrl = buildSearchUrl(board.origin)
    const fetchSearch = async (search, fresh = false) => {
      signal?.throwIfAborted()
      const body = new URLSearchParams({
        careerSiteUrlParams: JSON.stringify({
          page: 0, search, token: board.searchParams.get('token'), source: CAREER_SOURCE, pagesize: PAGE_SIZE, geo: 'India',
        }),
        lang: 'en',
      })
      const xml = await fetchText(searchUrl, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
        body, signal, fresh,
      })
      return readPage(xml)
    }
    const parentIndia = await fetchSearch('*:*')
    if (parentIndia === 0) throw new Error('Cuelogic parent board has no control results to validate search')
    const legacyNameMatches = await fetchSearch(SEARCH_TERM)
    const closingMatches = await fetchSearch(SEARCH_TERM, true)
    const closingParentIndia = await fetchSearch('*:*', true)
    signal?.throwIfAborted()
    if (closingParentIndia === 0) throw new Error('Cuelogic parent board has no closing control results')

    const empty = legacyNameMatches === 0 && closingMatches === 0
    const verifiedAt = now()
    const jobs = attachInventoryEvidence([], {
      status: empty ? 'verified-empty' : 'coverage-gap',
      surface: searchUrl,
      firstParty: true,
      listingComplete: empty,
      lifecycleCleanupAllowed: false,
      pagesFetched: 2,
      reportedTotal: empty ? 0 : null,
      indiaFacetCount: empty ? 0 : null,
      verifiedAt,
      reason: empty ? 'former-cuelogic-employer-merged-with-ltm-and-no-successor-name-matches'
        : 'successor-search-has-cuelogic-references-with-unresolved-role-attribution',
    })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', {
      value: { source: SOURCE, ...MERGER, parentIndia, closingParentIndia, legacyNameMatches, closingMatches, lifecycleCleanupAllowed: false },
    })
    return jobs
  },
})

export const run = async (options = {}) => createCuelogicScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
