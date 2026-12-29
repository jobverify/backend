import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { classifyScraperError } from '../../scraper-support/utils/failureClassification.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

import { CBNITS_CATALOG } from './catalog.js'
import {isCurrentCareerBundleURL,runCurrentCareerView} from './current20261220.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = CBNITS_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const defaultFetchText = async (url, signal) => {
 const response = await fetchTextWithRetry(url, {
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  },
  label: SOURCE,
  timeoutMs: 15000,
  attempts: 1, redirect: 'manual', credentials: 'omit', signal, includeResponseMetadata: true,
 }).catch((error) => {
  signal?.throwIfAborted()
  if (classifyScraperError(error).failureKind === 'blocked_or_access_denied') error.abortRetries = true
  throw error
 })
 if(response.status!==200||response.url!==url)throw Object.assign(new Error('CBNITS current unexpected response identity'),{abortRetries:true,failureKind:'coverage_gap'})
 return response.html
}

export const hasOfficialCareersShellSignal = (html = '') => {
  const raw = String(html ?? '')
  const legacy = /CBNITS/i.test(raw)
    && /Agentic AI, Cybersecurity & Intelligent Enterprise Solutions/i.test(raw)
    && /<div id="root"><\/div>/i.test(raw)
    && /\/assets\/index-[A-Za-z0-9_-]+\.js/i.test(raw)
  let current = false
  try {
    const data = JSON.parse(raw.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1] || 'null')
    current = data?.page === '/career' && data?.isFallback === false
      && /CBNITS/i.test(raw) && /id="__next"/.test(raw)
      && /\/_next\/static\/chunks\/pages\/career-[A-Za-z0-9_-]+\.js/.test(raw)
  } catch { /* A malformed current route is not a verified surface. */ }
  return legacy || current
}

export const hasServerRenderedJobsSignal = (html = '') => {
  const document = readNativeDocument(String(html))
  const roots = document.nodes(node => node.tag === 'root')
  // Introductory openings copy is present in the verified unpublished view.
  // Require an active application/detail link or an actual published job record.
  if (roots.some(node => /\bapply now\b/i.test(document.text(node)))) return true
  if (document.nodes(node => node.tag === 'a' && node.attrs.href).some(node => {
    try {
      const url = new URL(node.attrs.href, CAREERS_URL)
      return ['https:', 'http:'].includes(url.protocol)
        && /\/(?:apply(?:\/|$)|(?:careers?|jobs?)\/[^/]+)/i.test(url.pathname)
    } catch { return false }
  })) return true
  if (document.nodes(node => /(?:^|\/)JobPosting$/i.test(node.attrs.itemtype || '')).length) return true
  for (const node of document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')) {
    let data
    try { data = JSON.parse(node.raw || 'null') } catch { return true }
    const pending = [data]
    let visited = 0
    while (pending.length) {
      const value = pending.pop()
      if (!value || typeof value !== 'object') continue
      if (++visited > 4096) return true // Unknown structured data must not prove absence.
      const types = Array.isArray(value['@type']) ? value['@type'] : [value['@type']]
      if (types.some(type => typeof type === 'string' && /(?:^|\/)JobPosting$/i.test(type))) return true
      pending.push(...Object.values(value))
    }
  }
  return false
}

export const extractBundleUrl = (html = '') => {
  const raw = String(html ?? '')
  const legacy = raw.match(/<script[^>]+type=["']module["'][^>]+src=["'](\/assets\/index-[A-Za-z0-9_-]+\.js)["']/i)
  const current = raw.match(/<script[^>]+src=["'](\/_next\/static\/chunks\/pages\/career-[A-Za-z0-9_-]+\.js)["']/i)
  const match = current || legacy
  return match ? new URL(match[1], CAREERS_URL).toString() : null
}

export const hasOfficialCareersBundleSignal = (javascript = '') => {
  const bundle = String(javascript ?? '')
  const identity = /https:\/\/api\.cbnits\.com/i.test(bundle)
    && /getAllCareerPost/i.test(bundle)
    && /Join The CBNITS Team/i.test(bundle)
    && /Current career opportunities at CBNITS/i.test(bundle)
  const legacy = /path:["']\/career["']/i.test(bundle)
  const current = /\.push\(\["\/career",function/.test(bundle)
    && /Careers at CBNITS \| AI & Engineering Opportunities/.test(bundle)
    && /GET_CAREER_POST:"career\/getallCareerPost"/.test(bundle)
    && /let ([A-Za-z_$][\w$]*)=await \(0,[^)]+\)\(\);null==\1\|\|\1\.ack/.test(bundle)
    && !/\b(?:careerTitle|careerDescription|careerLocation|JobPosting)\b|\.(?:data|jobs)\.map\(/i.test(bundle)
  return identity && (legacy || current)
}

export const run = async ({ fetchText = defaultFetchText, now = () => new Date().toISOString(), signal } = {}) => {
 const started=performance.now(),deadline=started+180000,owned=new AbortController(),timer=setTimeout(()=>owned.abort(new DOMException('CBNITS source deadline','TimeoutError')),180000)
 const combined=signal?AbortSignal.any([signal,owned.signal]):owned.signal
 let next=started,totalBytes=0,reads=0
 const check=()=>{signal?.throwIfAborted();if(performance.now()>=deadline)throw new DOMException('CBNITS source deadline','TimeoutError');owned.signal.throwIfAborted()}
 const read=async url=>{
  check();if(++reads>8)throw new Error('CBNITS current request budget exceeded')
  if(fetchText===defaultFetchText&&performance.now()<next)await delay(Math.ceil(next-performance.now()),undefined,{signal:combined})
  check();next=performance.now()+1100
  const text=await fetchText(url,combined);check()
  if(typeof text!=='string'||Buffer.byteLength(text)>2000000||(totalBytes+=Buffer.byteLength(text))>8000000)throw new Error('CBNITS current response size budget exceeded')
  return text
 }
 try {
  const html = await read(CAREERS_URL)

  if (hasServerRenderedJobsSignal(html)) {
    throw new Error('CBNITS server-rendered public jobs appeared on the verified SPA shell route')
  }

  if (!hasOfficialCareersShellSignal(html)) {
    throw new Error('CBNITS verified first-party careers shell changed materially')
  }

  const bundleUrl = extractBundleUrl(html)
  const bundle = bundleUrl ? await read(bundleUrl) : ''
  if(isCurrentCareerBundleURL(bundleUrl))return await runCurrentCareerView({html,bundle,fetchText:read,check,now})
  if (!hasOfficialCareersBundleSignal(bundle)) {
    throw new Error('CBNITS verified first-party careers route bundle changed materially')
  }

  const jobs=attachInventoryEvidence([], {
    status: 'discovery-only', surface: CAREERS_URL, firstParty: true, listingComplete: false,
    pagesFetched: 1, reportedTotal: null, indiaFacetCount: null, verifiedAt: now(),
    reason: 'verified-careers-view-does-not-publish-the-fetched-legacy-api-records',
  })
  check();return jobs
 } finally {clearTimeout(timer);try{owned.abort()}finally{signal?.throwIfAborted()}}
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()

  if (process.argv.includes('--dry-run')) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
