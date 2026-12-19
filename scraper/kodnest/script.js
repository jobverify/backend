import { fetchJsonWithRetry } from '../../scraper-support/utils/fetch.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { readCurrentEmployerRoute } from './currentEmployerRoute.js'
import { captureCurrentOptions, need } from './currentRead20261219.js'
import { runCurrentKodNest } from './currentNative20261219.js'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'kodnest'
export const COMPANY = 'KodNest'
export const HOMEPAGE_URL = 'https://www.kodnest.com/'
export const CAREERS_ROUTE_URLS = [
  'https://www.kodnest.com/careers',
  'https://www.kodnest.com/careers/',
]

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const PUBLIC_JOBS_SIGNAL_PATTERNS = [
  /"@type"\s*:\s*"JobPosting"/i,
  /\bcurrent openings\b/i,
  /\bopen positions\b/i,
  /\bjob openings\b/i,
  /\bsearch jobs\b/i,
  /\bapply now\b/i,
  /\bjoin our team\b/i,
  /\bvacanc(?:y|ies)\b/i,
  /jobs\.lever\.co/i,
  /boards\.greenhouse\.io/i,
  /job-boards\.greenhouse\.io/i,
  /ashbyhq\.com/i,
  /myworkdayjobs/i,
  /workdayjobs/i,
  /smartrecruiters/i,
  /jobvite/i,
  /zohorecruit/i,
]

const BUNDLE_REQUIRED_PATTERNS = [
  /\bKodNest\b/i,
  /from\s*:\s*["']\/careers["']\s*,\s*action\s*:\s*["']410["']\s*,\s*note\s*:\s*["']P0:\s*no careers page yet["']/i,
  /from\s*:\s*["']\/privacy-policy["']\s*,\s*to\s*:\s*["']\/legal\/privacy["']\s*,\s*action\s*:\s*["']301["']/i,
]

const bounded = (operation, signal, discardLate) => new Promise((resolve, reject) => {
  let settled = false
  const discard = value => { if (discardLate) Promise.resolve().then(() => discardLate(value)).catch(() => {}) }
  const finish = (failed, value) => {
    if (settled) { if (!failed) discard(value); return }
    settled = true
    signal.removeEventListener('abort', abort)
    if (signal.aborted) { if (!failed) discard(value); reject(signal.reason) }
    else if (failed) reject(value)
    else resolve(value)
  }
  const abort = () => finish(true, signal.reason)
  if (signal.aborted) return abort()
  signal.addEventListener('abort', abort, { once: true })
  Promise.resolve().then(() => { signal.throwIfAborted(); return operation() }).then(value => finish(false, value), error => finish(true, error))
})

const checkPublicStatus = (page, requestedUrl) => {
  if (Number.isInteger(page?.status) && page.status >= 100 && page.status <= 599 && page.status !== 200) {
    throw Object.assign(Error(`KodNest public HTTP ${page.status} for ${requestedUrl}`), {
      code: 'KODNEST_PUBLIC_HTTP', status: page.status, httpStatus: page.status,
      requestedUrl, responseUrl: page.url || null, abortRetries: true, softFailure: true, upstreamOutage: true,
      failureKind: [401, 403, 407, 429].includes(page.status) ? 'public_access_denied' : 'upstream_http_error',
      sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    })
  }
  return page
}

const defaultRead = async (url, { signal: caller, withMetadata = false } = {}, javascript = false) => {
  const signal = caller ? AbortSignal.any([caller, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000)
  signal.throwIfAborted()
  const response = await bounded(() => fetch(url, {
    method: 'GET', redirect: 'follow', signal,
    headers: { 'User-Agent': USER_AGENT, Accept: javascript
      ? 'application/javascript,text/javascript,text/plain;q=0.9,*/*;q=0.8'
      : 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
  }), signal, response => disposeResponseBody(response, { bestEffort: true }))
  try {
    checkPublicStatus(response, url)
    const text = await bounded(() => response.text(), signal)
    signal.throwIfAborted()
    if (javascript) return withMetadata ? { text, status: response.status, url: response.url, contentType: response.headers?.get?.('content-type') || null } : text
    return { status: response.status, url: response.url, headers: { location: response.headers?.get?.('location') }, html: text }
  } catch (error) {
    try { await disposeResponseBody(response, { bestEffort: true }) } finally { signal.throwIfAborted() }
    throw error
  }
}
const defaultFetchPage = (url, options) => defaultRead(url, options)
const defaultFetchText = (url, options) => defaultRead(url, options, true)

export const extractBundleAssetPath = (html) => {
  const match = String(html ?? '').match(
    /<script\b[^>]*\btype=["']module["'][^>]*\bsrc=["']([^"']*\/assets\/index-[^"']+\.js)["']/i,
  )

  return match?.[1] ?? null
}

export const hasOfficialHomepageSignal = (html) => {
  const rawHtml = String(html ?? '')
  const legacyIdentity = /<title>\s*KodNest[^<]*Placement-ready engineering training\s*<\/title>/i.test(rawHtml)
    && /<meta[^>]+name=["']description["'][^>]+content=["']KodNest helps freshers become placement-ready with hands-on Java, Python, Data Science (?:&amp;|&) GenAI tracks, real projects, and outcome-driven coaching\.["']/i.test(rawHtml)
    && /<meta[^>]+property=["']og:url["'][^>]+content=["']https:\/\/kodnest\.com["']/i.test(rawHtml)
  const hasOrganizationIdentity = [...rawHtml.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].some(match => {
    try {
      const organization = JSON.parse(match[1])
      return organization['@type'] === 'EducationalOrganization' && organization.name === 'KodNest' && organization.url === 'https://kodnest.com'
    } catch { return false }
  })
  const currentIdentity = /<title>\s*KodNest (?:—|-) We Build Careers \| Career Outcome Engine\s*<\/title>/i.test(rawHtml)
    && /<meta[^>]+name=["']description["'][^>]+content=["']KodNest is a Career Outcome Engine\. We Build Careers\.["']/i.test(rawHtml)
    && /<meta[^>]+property=["']og:site_name["'][^>]+content=["']KodNest["']/i.test(rawHtml)
    && hasOrganizationIdentity
  return (legacyIdentity || currentIdentity)
    && /<meta[^>]+name=["']author["'][^>]+content=["']KodNest["']/i.test(rawHtml)
    && /<meta[^>]+name=["']twitter:site["'][^>]+content=["']@KodNest["']/i.test(rawHtml)
    && /<div id=["']root["']><\/div>/i.test(rawHtml)
    && extractBundleAssetPath(rawHtml) !== null
}

export const hasPublicJobsSignal = (html) =>
  PUBLIC_JOBS_SIGNAL_PATTERNS.some((pattern) => pattern.test(String(html ?? '')))

export const hasVerifiedBundleSignal = (bundleText) =>
  BUNDLE_REQUIRED_PATTERNS.every((pattern) => pattern.test(String(bundleText ?? '')))

export const routeMatchesVerifiedShell = (html, bundlePath) =>
  hasOfficialHomepageSignal(html)
  && extractBundleAssetPath(html) === bundlePath
  && !hasPublicJobsSignal(html)


export const PUBLIC_CAREERS_URL = 'https://kodnest.com/career'
const PUBLIC_CAREERS_BACKEND = 'https://copqjvapsjgzgzxfsrrf.supabase.co'

const extractPublicCareersConfig = (bundle = '') => {
  const hubPath = bundle.match(/assets\/CareerHub-[A-Za-z0-9_-]+\.js/)?.[0]
  if (!hubPath) return null
  const dataPath = bundle.match(/assets\/careers-[A-Za-z0-9_-]+\.js/)?.[0]
  const origin = bundle.match(/https:\/\/[a-z0-9]+\.supabase\.co/)?.[0]
  const keys = [...new Set([...bundle.matchAll(/eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g)].map((match) => match[0]))]
  const publicKeys = keys.filter((key) => {
    try {
      const claims = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString())
      return claims.role === 'anon' && claims.ref === 'copqjvapsjgzgzxfsrrf'
    } catch {
      return false
    }
  })
  if (!dataPath || origin !== PUBLIC_CAREERS_BACKEND || publicKeys.length !== 1) {
    throw new Error('KodNest verified public careers backend changed materially')
  }
  return { origin, key: publicKeys[0], hubPath, dataPath }
}

const defaultFetchJson = (url, options = {}) => fetchJsonWithRetry(url, {
  ...options, label: SOURCE, timeoutMs: 15000,
})

const readPublicCareers = async ({ config, bundleAssetPath, fetchPage, fetchText, fetchJson, now, pageSize, maxPages }) => {
  const careersPage = await fetchPage(PUBLIC_CAREERS_URL)
  if (careersPage.status !== 200 || !routeMatchesVerifiedShell(careersPage.html, bundleAssetPath)) {
    throw new Error('KodNest verified public careers shell changed materially')
  }
  const hub = await fetchText(new URL(config.hubPath, HOMEPAGE_URL).toString())
  const dataModule = await fetchText(new URL(config.dataPath, HOMEPAGE_URL).toString())
  if (!hub.includes('Careers at KodNest') || !hub.includes(PUBLIC_CAREERS_URL)
    || !hub.includes('/career/')
    || !/\.from\(["']career_jobs["']\)\.select\(["']\*["']\)\.eq\(["']status["'],["']published["']\)/.test(dataModule)) {
    throw new Error('KodNest verified public careers client contract changed materially')
  }
  const scrapedAt = now()
  const currentTime = new Date(scrapedAt).getTime()
  const jobs = new Map()
  for (let page = 0; page < maxPages; page += 1) {
    const url = new URL('/rest/v1/career_jobs', config.origin)
    url.search = new URLSearchParams({ select: '*', status: 'eq.published', order: 'published_at.desc', limit: String(pageSize), offset: String(page * pageSize) }).toString()
    const records = await fetchJson(url.toString(), { headers: { apikey: config.key, Authorization: 'Bearer ' + config.key } })
    if (!Array.isArray(records)) throw new Error('KodNest careers feed no longer returns a jobs array')
    for (const record of records) {
      if (!record?.id || !record.slug || !record.title || record.status !== 'published') {
        throw new Error('KodNest careers feed contains an invalid published job')
      }
      if (record.closes_at && !Number.isFinite(Date.parse(record.closes_at))) {
        throw new Error('KodNest careers feed contains an invalid closing date')
      }
      if (record.closes_at && currentTime >= Date.parse(record.closes_at)) continue
      const location = record.location_label || ''
      if (!/\b(?:India|Bengaluru|Bangalore)\b/i.test(location)) continue
      const sourceUrl = PUBLIC_CAREERS_URL + '/' + encodeURIComponent(record.slug)
      const jobDescription = [record.summary, record.jd_markdown, ...(record.responsibilities || []), ...(record.requirements || []), ...(record.perks || [])].filter(Boolean).join('\n')
      jobs.set(record.id, {
        title: record.title, company: COMPANY, source: SOURCE,
        jobId: SOURCE + '-' + record.id, requisitionId: record.id,
        location, city: /Bengaluru|Bangalore/i.test(location) ? 'Bengaluru' : null, country: 'India',
        employmentType: ({ full_time: 'Full-time', part_time: 'Part-time', contract: 'Contract', intern: 'Internship' })[record.employment_type] || null,
        remoteStatus: /remote/i.test(location) ? 'Remote' : /hybrid/i.test(location) ? 'Hybrid' : 'On-site',
        experienceRequired: record.experience_min == null ? null : String(record.experience_min) + (record.experience_max == null ? '+' : '-' + record.experience_max) + ' years',
        department: null, minimumQualification: null, preferredQualification: null, requiredSkills: [],
        jobDescription: jobDescription || null, postingDate: record.published_at || null, closingDate: record.closes_at || null,
        link: sourceUrl, sourceUrl, applyUrl: sourceUrl, companyCareerPage: PUBLIC_CAREERS_URL, companyDomain: 'kodnest.com',
        atsPlatform: 'official-company-site', scrapedAt,
      })
    }
    if (records.length < pageSize) return [...jobs.values()]
  }
  throw new Error('KodNest careers feed exceeded the verified pagination limit')
}

export const createLegacyKodNestScraper = ({ now = () => new Date().toISOString(), pageSize = 100, maxPages = 25 } = {}) => ({
  async run(options = {}) {
    const caller = options.signal
    caller?.throwIfAborted()
    const checked = operation => { caller?.throwIfAborted(); try { return operation() } finally { caller?.throwIfAborted() } }
    const timeoutMs = checked(() => options.timeoutMs ?? 60000)
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 300000) throw Error('KodNest invalid bounded source deadline')
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(Error('KodNest bounded source deadline exceeded')), timeoutMs)
    const signal = caller ? AbortSignal.any([caller, controller.signal]) : controller.signal
    try {
    const pageReader = checked(() => options.fetchPage ?? defaultFetchPage)
    const textReader = checked(() => options.fetchText ?? defaultFetchText)
    const jsonReader = checked(() => options.fetchJson ?? defaultFetchJson)
    const fetchPage = async url => checkPublicStatus(await bounded(() => Reflect.apply(pageReader, undefined, [url, { signal }]), signal), url)
    const fetchText = async (url, extra = {}) => {
      const value = await bounded(() => Reflect.apply(textReader, undefined, [url, { ...extra, signal }]), signal)
      if (value && typeof value === 'object') checkPublicStatus(value, url)
      return value
    }
    const fetchJson = (url, extra = {}) => bounded(() => Reflect.apply(jsonReader, undefined, [url, { ...extra, signal }]), signal)
    const observedNow = () => checked(() => now())
    const homepage = await fetchPage(HOMEPAGE_URL)
    const currentAudit = await readCurrentEmployerRoute({ homepage, fetchPage, fetchText, now: observedNow, signal, metadataFreeControl: textReader !== defaultFetchText })
    if (currentAudit) {
      const observer = checked(() => options.onNativeAudit)
      if (observer !== undefined && observer !== null) {
        const clone = structuredClone(currentAudit)
        signal.throwIfAborted()
        await bounded(() => Reflect.apply(observer, undefined, [clone]), signal)
      }
      signal.throwIfAborted()
      throw Object.assign(Error('KodNest current employer careers route is retired to the homepage; company openings remain unavailable'), {
        code: 'KODNEST_EMPLOYER_CAREERS_UNAVAILABLE', failureKind: 'inventory_unavailable',
        softFailure: true, upstreamOutage: false, abortRetries: true,
        sourceScopeComplete: false, lifecycleCleanupAllowed: false, nativeCollectionEvidence: currentAudit,
      })
    }

    if (homepage.status !== 200 || !hasOfficialHomepageSignal(homepage.html)) {
      throw new Error('KodNest verified official homepage no longer matches the known public surface')
    }

    if (hasPublicJobsSignal(homepage.html)) {
      throw new Error('KodNest homepage now appears to expose a public jobs surface')
    }

    const bundleAssetPath = extractBundleAssetPath(homepage.html)
    if (!bundleAssetPath) {
      throw new Error('KodNest homepage no longer exposes the verified client bundle')
    }

    const bundleUrl = new URL(bundleAssetPath, HOMEPAGE_URL).toString()
    const bundleText = await fetchText(bundleUrl)
    const publicCareersConfig = extractPublicCareersConfig(bundleText)
    if (publicCareersConfig) {
      return await readPublicCareers({ config: publicCareersConfig, bundleAssetPath, fetchPage, fetchText, fetchJson, now: observedNow, pageSize, maxPages })
    }
    if (!hasVerifiedBundleSignal(bundleText)) {
      throw new Error('KodNest client bundle changed materially or no longer confirms the verified no-careers route contract')
    }

    for (const careersRouteUrl of CAREERS_ROUTE_URLS) {
      const careersRoute = await fetchPage(careersRouteUrl)

      if (careersRoute.status !== 200 || !routeMatchesVerifiedShell(careersRoute.html, bundleAssetPath)) {
        throw new Error('KodNest careers routes changed materially or now expose public jobs')
      }
    }

    return []
    } finally { clearTimeout(timer); caller?.throwIfAborted() }
  },
})

export const createKodNestScraper = (defaults = {}) => ({
  async run(passed = {}) {
    const context = captureCurrentOptions(defaults, passed)
    const { options } = context
    if (options.fetchPage !== undefined) {
      need(typeof options.fetchPage === 'function' && options.fetchImpl === undefined, 'explicit legacy page callback requires an unmixed transport')
      return createLegacyKodNestScraper({ now: options.now, pageSize: options.pageSize, maxPages: options.maxPages }).run(options)
    }
    return runCurrentKodNest(context)
  },
})

export const run = async (options = {}) => createKodNestScraper().run(options)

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
