import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { PVR_INOX_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = PVR_INOX_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const CAREERS_ROUTE_URLS = [...PROVIDER_METADATA.careerRouteUrls]

const CLIENT_URL = HOMEPAGE_URL + 'static/js/main.e2a961b1.js'
const CLIENT_SHA256 = '8f56d9c22a1b58c17f4c7d36d1a21498f3fa690821a7e6d297ba8cfe229c0d97'
const CAREERS_CHUNKS = [
  { id: 2469, build: '2ed6aabe', sha256: '29baf4f631778cab5a288abfec08cd47fcddf6a23a7161afac7470182d40e581' },
  { id: 7977, build: '9af19d56', sha256: 'd111cac507008a8fc16fee3119f22c2d39cf28f218f4d7958087dca0930f77e3' },
  { id: 235, build: '8a31490f', sha256: '73c2db4141ef021aeea6a6050a47319e6665cab67a426901b6f84083467160bc' },
]

const decodeHtml = (value) => String(value ?? '')
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/&#39;|&apos;|&#8217;|&rsquo;/gi, "'")
  .replace(/&#8211;|&ndash;/gi, '-')
  .replace(/&#8212;|&mdash;/gi, '-')
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')

const normalizeWhitespace = (value) => {
  const normalized = decodeHtml(String(value ?? ''))
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const stripTags = (value) => normalizeWhitespace(
  decodeHtml(String(value ?? ''))
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' '),
)

export const hasGenericSpaShellSignal = (html = '') => {
  const page = String(html ?? '')
  const text = stripTags(page) || ''

  return /meta[^>]+name=["']description["'][^>]+Book movie tickets online at PVR Cinemas\./i.test(page)
    && /meta[^>]+property=["']og:title["'][^>]+Book Movie Tickets Online \| PVR INOX Cinemas/i.test(page)
    && /meta[^>]+property=["']og:url["'][^>]+https:\/\/www\.inoxmovies\.com\//i.test(page)
    && /meta[^>]+property=["']og:site_name["'][^>]+PVR INOX Cinemas/i.test(page)
    && /<div[^>]+id=["']root["'][^>]*><\/div>/i.test(page)
    && /\/static\/js\/main\.[a-z0-9]+\.js/i.test(page)
    && text.includes('You need to enable JavaScript to run this app.')
}

export const hasPublicJobsSignal = (html = '') => {
  const page = String(html ?? '')
  const text = stripTags(page) || ''

  return /"@type"\s*:\s*"JobPosting"/i.test(page)
    || /(jobs\.lever\.co|boards\.greenhouse\.io|job-boards\.greenhouse\.io|ashbyhq\.com|myworkdayjobs|workdayjobs|smartrecruiters|jobvite|darwinbox)/i.test(page)
    || /\b(current openings|open positions|job openings|search jobs|view jobs|apply now|join our team)\b/i.test(text)
    || /<article\b/i.test(page)
}

const defaultFetchPage = async (url, { signal, fetchImpl }) => {
  const response = await boundedDeclaredPublicGet(url, {
    signal,
    timeoutMs: 15000,
    overflowError: new Error('PVR INOX public careers response exceeds the verified byte limit'),
    fetchImpl: (request, init) => fetchImpl(request, { ...init, credentials: 'omit', cache: 'no-store' }),
  })
  return {
    status: response.status,
    url: response.url,
    headers: response.headers,
    html: Buffer.from(response.bodyBase64, 'base64').toString('utf8'),
  }
}

const readProgram = async (read, url, sha256) => {
  const body = await read(url)
  if (createHash('sha256').update(body).digest('hex') !== sha256) {
    throw new Error('PVR INOX verified Careers client program changed at ' + url)
  }
  return body
}

const hasClientDeclaration = html => {
  const document = readNativeDocument(html)
  const scripts = document.nodes(node => node.tag === 'script' && typeof node.attrs.src === 'string'
    && !Object.hasOwn(node.attrs, 'nomodule') && /^(?:|module|text\/javascript|application\/javascript)$/i.test(node.attrs.type || '')
    && URL.canParse(node.attrs.src, CAREERS_URL) && new URL(node.attrs.src, CAREERS_URL).href === CLIENT_URL)
  return scripts.length === 1
}

const verifyCareersIntake = async read => {
  const main = await readProgram(read, CLIENT_URL, CLIENT_SHA256)
  if (!main.includes('path:"/careers-us",name:"careers-us",element:(0,g.jsx)(Nr,{})')
    || !main.includes('Nr=xn.lazy(()=>Promise.all([n.e(2469),n.e(7977),n.e(235)]).then(n.bind(n,97492)))')
    || !main.includes('n.u=e=>"static/js/"+') || !main.includes('n.p="/"')
    || CAREERS_CHUNKS.some(chunk => !main.includes(chunk.id + ':"' + chunk.build + '"'))) {
    throw new Error('PVR INOX verified Careers route and client asset handoff changed')
  }
  let component
  for (const chunk of CAREERS_CHUNKS) {
    const body = await readProgram(read, HOMEPAGE_URL + 'static/js/' + chunk.id + '.' + chunk.build + '.chunk.js', chunk.sha256)
    if (chunk.id === 235) component = body
  }
  if (!component?.includes('97492:(e,s,a)=>{') || !component.includes('className:"career-post"')
    || !component.includes('initialValues:{name:"",email:"",mobile:"",depart:"",resume:""}')
    || !component.includes('Please select department') || !component.includes('Upload Resume')) {
    throw new Error('PVR INOX verified generic Careers intake changed')
  }
}

export const createPvrInoxScraper = () => ({
  async run({ fetchPage = defaultFetchPage, fetchImpl = globalThis.fetch, signal, now = () => new Date().toISOString() } = {}) {
    const read = async url => {
      signal?.throwIfAborted()
      const page = await fetchPage(url, { signal, fetchImpl })
      signal?.throwIfAborted()
      await requireNativeHttpResponse({ status: page.status, url: page.url, headers: new Headers(page.headers), body: null, bodyUsed: true }, url, {
        context: 'PVR INOX verified public careers surface unavailable', signal, callerSignal: signal ?? null,
      })
      signal?.throwIfAborted()
      if (typeof page.html !== 'string') throw new Error('PVR INOX public careers response body unavailable')
      return page.html
    }

    const careers = await read(CAREERS_URL)
    if (hasPublicJobsSignal(careers) || !hasGenericSpaShellSignal(careers) || !hasClientDeclaration(careers)) {
      throw new Error('PVR INOX verified Careers route or client declaration changed materially')
    }
    await verifyCareersIntake(read)

    const jobs = attachInventoryEvidence([], {
      status: 'coverage-gap', surface: CAREERS_URL, firstParty: true, listingComplete: false,
      lifecycleCleanupAllowed: false, pagesFetched: 1, reportedTotal: null, indiaFacetCount: null,
      verifiedAt: now(), reason: 'verified-generic-career-intake-with-unknown-vacancy-inventory',
    })
    const observation = { source: SOURCE, recordKind: 'hiring-signals', observedRecordCount: 1, observedVacancyCount: 0,
      sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null }
    attachSourceObservationEvidence(jobs, observation)
    Object.defineProperty(jobs, 'nativeCollectionEvidence', {
      configurable: true,
      value: { ...observation, publisherCareersUrl: CAREERS_URL, publishedIntake: 'generic-resume-intake',
        declarationClientUrl: CLIENT_URL, applicationActionPerformed: false, lifecycleCleanupAllowed: false },
    })
    return jobs
  },
})

export const run = async (options = {}) => createPvrInoxScraper().run(options)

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
