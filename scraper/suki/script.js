import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { postingDate } from '../../scraper-support/native-sources/jobPostingData.js'
import { nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { composeAbortSignals, fetchJsonWithRetry } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import SUKI_CATALOG from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'
const FETCH_TIMEOUT_MS = 15000

const PUBLIC_JOB_PATTERNS = [
  /\bopen positions @ suki\b/i,
  /\bapply\b/i,
  /gh_jid=\d+/i,
  /weekdayJdUid=/i,
]

export const PROVIDER_METADATA = SUKI_CATALOG
export const SOURCE = SUKI_CATALOG.source
export const COMPANY = SUKI_CATALOG.companyName
export const OFFICIAL_BRAND_NAME = SUKI_CATALOG.officialBrandName
export const VERIFIED_ON = SUKI_CATALOG.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = SUKI_CATALOG.verifiedSurfaceSummary
export const CAREERS_PAGE_URL = SUKI_CATALOG.officialCareersPageUrl
export const OFFICIAL_CAREERS_HANDOFF_URL = SUKI_CATALOG.officialCareersHandoffUrl
export const GREENHOUSE_JOBS_API_URL = SUKI_CATALOG.greenhouseJobsApiUrl

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&#39;|&apos;|&rsquo;|&#x27;/gi, "'")
  .replace(/&quot;/gi, '"')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const matchesExpectedUrl = (value, expected) => {
  try {
    const actualUrl = new URL(value)
    const expectedUrl = new URL(expected)

    const normalizePath = (pathname) => pathname === '/' ? '/' : pathname.replace(/\/+$/, '')

    return actualUrl.origin === expectedUrl.origin && !actualUrl.username && !actualUrl.password && !actualUrl.hash
      && normalizePath(actualUrl.pathname) === normalizePath(expectedUrl.pathname)
      && actualUrl.search === expectedUrl.search
  } catch {
    return false
  }
}

const defaultFetchPage = async (url, { signal } = {}) => {
  const response = await withCallerAbort(signal, () => fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,text/javascript,application/javascript,*/*;q=0.8',
    },
    redirect: 'manual',
    signal: composeAbortSignals(signal, AbortSignal.timeout(FETCH_TIMEOUT_MS)),
  }))

  return {
    status: checkedCaller(signal, () => response.status),
    url: checkedCaller(signal, () => response.url),
    html: await withCallerAbort(signal, () => {
      const readText = checkedCaller(signal, () => response.text)
      return Reflect.apply(readText, response, [])
    }),
  }
}

const defaultFetchJson = (url, { signal } = {}) => fetchJsonWithRetry(url, {
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'application/json',
    Referer: OFFICIAL_CAREERS_HANDOFF_URL,
  },
  label: `${SOURCE}-greenhouse`,
  timeoutMs: FETCH_TIMEOUT_MS,
  signal,
})

export const extractOpenPositionsHandoffUrl = (html = '') => {
  const document = readNativeDocument(html)
  const linked = document.nodes(node => node.tag === 'a' && node.attrs.href).some(node => {
    try { return matchesExpectedUrl(new URL(node.attrs.href, CAREERS_PAGE_URL), OFFICIAL_CAREERS_HANDOFF_URL) }
    catch { return false }
  })
  return linked ? OFFICIAL_CAREERS_HANDOFF_URL : null
}

export const pageExposesPublicJobListings = (html = '') =>
  PUBLIC_JOB_PATTERNS.some((pattern) => pattern.test(String(html ?? '')))

export const hasOfficialCareersSignal = (html = '') => {
  const normalized = normalizeWhitespace(html)

  return normalized.includes('Help shape the future of healthcare with AI')
    && normalized.includes('Join the Team')
    && normalized.includes('Level-up your career by applying to opportunities at Suki.')
    && normalized.includes('Suki AI, Inc.')
    && extractOpenPositionsHandoffUrl(html) === OFFICIAL_CAREERS_HANDOFF_URL
}

export const hasVerifiedGreenhouseShell = (html = '') => {
  const normalized = normalizeWhitespace(html)

  const document = readNativeDocument(html)
  return /open positions at suki \| healthcare ai jobs/i.test(String(html ?? ''))
    && normalized.includes('Current Openings')
    && normalized.includes('Company')
    && normalized.includes('Careers')
    && normalized.includes('Policies')
    && normalized.includes('Trust Portal')
    && document.nodes(node => node.tag === 'div' && node.attrs.id === 'grnhse_app').length === 1
    && document.nodes(node => node.tag === 'base').length === 0
}

function getDeclaredClientUrl(html) {
  const document = readNativeDocument(html)
  const modules = document.nodes(node => node.tag === 'script' && node.attrs.type === 'module' && !node.attrs.src)
    .filter(node => /\bwindow\.__reactRouterRouteModules\s*=/.test(node.raw))
  if (modules.length !== 1) return null
  const router = /\bwindow\.__reactRouterRouteModules\s*=\s*\{([^{}]+)\}/.exec(modules[0].raw)
  const entry = /"web-sub-page"\s*:\s*(route\d+)\b/.exec(router?.[1] || '')
  if (!entry) return null
  const declaration = new RegExp('\\bimport\\s+\\*\\s+as\\s+' + entry[1]
    + '\\s+from\\s+["\'](/assets/page-[\\w-]+\\.js)["\']').exec(modules[0].raw)
  const asset = declaration?.[1]
  if (!asset || document.nodes(node => node.tag === 'link' && node.attrs.rel === 'modulepreload' && node.attrs.href === asset).length !== 1) return null
  return new URL(asset, OFFICIAL_CAREERS_HANDOFF_URL).href
}

function clientDeclaresGreenhouseBoard(program) {
  const origin = 'https://job-boards.greenhouse.io'
  const token = SUKI_CATALOG.greenhouseBoardToken
  if (typeof program !== 'string' || !/getElementById\(\s*["']grnhse_app["']\s*\)/.test(program)) return false
  const settings = [...program.matchAll(/\.Settings\s*=\s*\{([^{}]+)\}/g)]
    .map(match => match[1]).filter(value => /\bboardURI\s*:/.test(value))
  if (settings.length !== 1) return false
  const field = name => new RegExp('(?:^|,)\\s*' + name + '\\s*:\\s*["\']([^"\']+)["\']').exec(settings[0])?.[1]
  return field('targetDomain') === origin
    && field('boardURI') === origin + '/embed/job_board?for=' + token
    && field('applicationURI') === origin + '/embed/job_app?for=' + token
    && matchesExpectedUrl(field('baseURI'), OFFICIAL_CAREERS_HANDOFF_URL)
}

const decodeHtml = (value) => normalizeWhitespace(
  String(value ?? '')
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&rsquo;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/<(br|\/p|\/div|\/li|\/ul|\/ol|\/h[1-6])\b[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, ' '),
)

const isExplicitIndiaLocation = value => nativeLocationCountryName(value) === 'India' || /^remote\s*\(india\)$/i.test(value)

const isSukiIndiaOffice = (office) =>
  normalizeWhitespace(office?.name)?.toLowerCase() === 'suki india'

const isVerifiedForeignOffice = (office) => {
  const name = normalizeWhitespace(office?.name)?.toLowerCase()
  const location = normalizeWhitespace(office?.location) || ''

  if (name === 'suki hq') {
    return /\bRedwood City\b/i.test(location) && /(?:\bCA\b|\bCalifornia\b)/i.test(location)
  }

  return name === 'suki us remote' && /\bUnited States\b/i.test(location)
}

const classifyJobScope = (primaryLocation, offices) => {
  const indiaOffice = offices.find(isSukiIndiaOffice)
  const foreignOffice = offices.some(isVerifiedForeignOffice)
  if (isExplicitIndiaLocation(primaryLocation)) return !indiaOffice && foreignOffice ? null : { indiaLocation: primaryLocation }
  if (indiaOffice) {
    const indiaOfficeLocation = normalizeWhitespace(indiaOffice.location)
    if (/^(?:Bangalore|Bengaluru)(?:,|$)/i.test(primaryLocation)) return { indiaLocation: primaryLocation }
    return { indiaLocation: isExplicitIndiaLocation(indiaOfficeLocation) ? indiaOfficeLocation : 'India' }
  }
  return foreignOffice ? { indiaLocation: null } : null
}

const deriveCity = (location) => {
  const normalized = normalizeWhitespace(location)
  if (!normalized || /^(?:India|Remote)$/i.test(normalized)) return null
  return normalizeWhitespace(normalized.split(',')[0])
}

const normalizeJobUrl = (value, jobId) => {
  const normalizedJobId = normalizeWhitespace(jobId)
  if (!normalizedJobId) return null

  try {
    const url = new URL(value)
    if (url.origin !== 'https://www.suki.ai' || url.username || url.password || url.hash) return null
    if (url.pathname.replace(/\/+$/, '') !== '/open-positions') return null
    if (url.searchParams.get('gh_jid') !== normalizedJobId) return null
    return `${OFFICIAL_CAREERS_HANDOFF_URL.replace(/\/$/, '')}?gh_jid=${encodeURIComponent(normalizedJobId)}`
  } catch {
    return null
  }
}

export const extractIndiaJobsFromGreenhousePayload = (
  payload,
  { scrapedAt = new Date().toISOString() } = {},
) => {
  if (!Array.isArray(payload?.jobs) || !Number.isInteger(payload?.meta?.total)) {
    throw new Error('Suki Greenhouse jobs API no longer exposes the expected complete payload')
  }

  if (payload.meta.total !== payload.jobs.length) {
    throw new Error('Suki Greenhouse jobs API total no longer matches the returned jobs')
  }

  const jobs = []
  const seenIds = new Set()

  for (const job of payload.jobs) {
    const primaryLocation = normalizeWhitespace(job?.location?.name)
    const jobId = normalizeWhitespace(job?.id)
    const title = normalizeWhitespace(job?.title)
    const sourceUrl = normalizeJobUrl(job?.absolute_url, jobId)
    const companyName = normalizeWhitespace(job?.company_name)

    if (companyName?.toLowerCase() !== COMPANY.toLowerCase()) {
      throw new Error('Suki Greenhouse jobs API no longer maps to the verified company identity')
    }

    if (!/^[1-9]\d*$/.test(jobId) || !title || !primaryLocation || !sourceUrl || !Array.isArray(job?.offices)) {
      throw new Error('Suki Greenhouse job no longer exposes the verified public job contract')
    }

    if (seenIds.has(jobId)) throw new Error('Suki Greenhouse feed repeats a job ID')
    seenIds.add(jobId)
    const scope = classifyJobScope(primaryLocation, job.offices)
    if (!scope) {
      throw new Error('Suki Greenhouse job does not establish India or verified foreign location scope')
    }

    const { indiaLocation } = scope
    if (!indiaLocation) continue
    const description = decodeHtml(job?.content)
    if (!description) throw new Error('Suki Greenhouse job is missing the published role description')
    const closingDate = postingDate(job.application_deadline)
    if (job.application_deadline && !closingDate) throw new Error('Suki Greenhouse job has an invalid application deadline')
    if (closingDate && Date.parse(closingDate) < Date.parse(scrapedAt)) continue

    jobs.push({
      title,
      company: COMPANY,
      location: indiaLocation,
      city: deriveCity(indiaLocation),
      state: null,
      country: 'India',
      department: normalizeWhitespace(job?.departments?.[0]?.name),
      jobCategory: normalizeWhitespace(job?.departments?.[0]?.name),
      jobId,
      requisitionId: normalizeWhitespace(job?.requisition_id),
      sourceUrl,
      applyUrl: sourceUrl,
      link: sourceUrl,
      source: SOURCE,
      employmentType: null,
      experienceRequired: null,
      minimumQualification: null,
      preferredQualification: null,
      requiredSkills: [],
      postingDate: postingDate(job.first_published),
      closingDate,
      jobDescription: description,
      remoteStatus: /\bremote\b/i.test(indiaLocation) ? 'Remote' : null,
      scrapedAt,
      sourceScopeComplete: false,
      lifecycleCleanupAllowed: false,
      companyCareerPage: CAREERS_PAGE_URL,
      companyDomain: SUKI_CATALOG.companyDomain,
      atsPlatform: SUKI_CATALOG.atsPlatform,
    })
  }

  return jobs
}

const rosterSignature = payload => JSON.stringify(payload.jobs.map(job => [
  String(job.id), job.title, job.absolute_url, job.requisition_id, job.updated_at, job.first_published,
  job.application_deadline, job.content, job.location.name,
  job.offices.map(office => [office?.name, office?.location]).sort(),
  job.departments?.map(department => department?.name),
]).sort((left, right) => left[0].localeCompare(right[0])))

const throwIfAborted = (signal) => {
  if (signal?.aborted) {
    throw signal.reason
  }
}

const checkedCaller = (signal, operation) => {
  throwIfAborted(signal)
  try { return operation() } finally { throwIfAborted(signal) }
}

const withCallerAbort = (signal, operation) => new Promise((resolve, reject) => {
  let settled = false
  const finish = (failed, value) => {
    if (settled) return
    settled = true
    signal?.removeEventListener('abort', onAbort)
    if (signal?.aborted) reject(signal.reason)
    else if (failed) reject(value)
    else resolve(value)
  }
  const onAbort = () => finish(true, signal.reason)
  try {
    throwIfAborted(signal)
    signal?.addEventListener('abort', onAbort, { once: true })
    throwIfAborted(signal)
    const pending = Promise.resolve(operation())
    // Own a returned promise before checking cancellation after its factory.
    Promise.prototype.then.call(pending, value => finish(false, value), error => finish(true, error))
    if (signal?.aborted) onAbort()
  } catch (error) {
    finish(true, error)
  }
})

export const createSukiScraper = () => ({
  async run(options = {}) {
    const signal = options.signal
    const readOption = name => checkedCaller(signal, () => options[name])
    const { fetchPage = defaultFetchPage, fetchJson = defaultFetchJson, now = () => new Date().toISOString() } = {
      fetchPage: readOption('fetchPage'), fetchJson: readOption('fetchJson'), now: readOption('now'),
    }
    throwIfAborted(signal)
    const careersPage = await withCallerAbort(signal, () => fetchPage(CAREERS_PAGE_URL, { signal }))
    throwIfAborted(signal)

    if (
      checkedCaller(signal, () => Number(careersPage?.status)) !== 200
      || !checkedCaller(signal, () => matchesExpectedUrl(careersPage?.url, CAREERS_PAGE_URL))
      || !checkedCaller(signal, () => hasOfficialCareersSignal(careersPage?.html))
    ) {
      throw new Error('The verified Suki careers page changed materially')
    }

    if (checkedCaller(signal, () => extractOpenPositionsHandoffUrl(careersPage?.html)) !== OFFICIAL_CAREERS_HANDOFF_URL) {
      throw new Error('The verified Suki open positions handoff changed materially')
    }

    const handoffPage = await withCallerAbort(signal, () => fetchPage(OFFICIAL_CAREERS_HANDOFF_URL, { signal }))
    throwIfAborted(signal)

    if (
      checkedCaller(signal, () => Number(handoffPage?.status)) !== 200
      || !checkedCaller(signal, () => matchesExpectedUrl(handoffPage?.url, OFFICIAL_CAREERS_HANDOFF_URL))
      || !checkedCaller(signal, () => hasVerifiedGreenhouseShell(handoffPage?.html))
    ) {
      throw new Error('The verified Suki open positions surface changed materially')
    }

    const clientUrl = checkedCaller(signal, () => getDeclaredClientUrl(handoffPage.html))
    if (!clientUrl) throw new Error('Suki open positions page no longer declares its Greenhouse route client')
    const client = await withCallerAbort(signal, () => fetchPage(clientUrl, { signal }))
    if (checkedCaller(signal, () => Number(client?.status)) !== 200
      || !checkedCaller(signal, () => matchesExpectedUrl(client?.url, clientUrl))
      || !checkedCaller(signal, () => clientDeclaresGreenhouseBoard(client?.html))) {
      throw new Error('Suki route client no longer declares the verified Greenhouse board')
    }

    const scrapedAt = checkedCaller(signal, () => new Date(now()).toISOString())
    const loadFeed = () => withCallerAbort(signal, () => fetchJson(GREENHOUSE_JOBS_API_URL, { signal }))
    const opening = await loadFeed()
    const jobs = checkedCaller(signal, () => extractIndiaJobsFromGreenhousePayload(opening, { scrapedAt }))
    const signature = checkedCaller(signal, () => rosterSignature(opening))
    const closing = await loadFeed()

    return checkedCaller(signal, () => {
      extractIndiaJobsFromGreenhousePayload(closing, { scrapedAt })
      if (signature !== rosterSignature(closing)) throw new Error('Suki Greenhouse roster changed during extraction')
      attachSourceObservationEvidence(jobs, {
        source: SOURCE,
        recordKind: 'vacancy-rows',
        observedRecordCount: opening.jobs.length,
        observedVacancyCount: opening.jobs.length,
        sourceScopeComplete: false,
      })
      return attachInventoryEvidence(jobs, {
        status: opening.jobs.length > 0 ? 'complete-inventory' : 'verified-empty',
        surface: GREENHOUSE_JOBS_API_URL,
        firstParty: true,
        listingComplete: true,
        lifecycleCleanupAllowed: false,
        pagesFetched: 5,
        reportedTotal: opening.meta.total,
        indiaFacetCount: jobs.length,
        verifiedAt: scrapedAt,
        reason: 'suki-publisher-declared-greenhouse-board',
      })
    })
  },
})

export const run = async (options = {}) => createSukiScraper().run(options)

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
