import path from 'path'
import { fileURLToPath } from 'url'

import { loadConfig } from '../../scraper-support/utils/loadConfig.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const config = loadConfig(currentDir)

export const HOMEPAGE_URL = 'https://multicorewareinc.com/'
export const CAREERS_PAGE_URL = 'https://multicorewareinc.com/careers/'
export const CAREERS_PORTAL_URL = 'https://multicorewareinc.zohorecruit.in/jobs/Careers'
export const CAREERS_API_URL =
  'https://multicorewareinc.zohorecruit.in/recruit/v2/public/Job_Openings?pagename=Careers&source=CareerSite'

const COMPANY = 'MulticoreWare'
const SOURCE = 'multicoreware'
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36'

const normalizeWhitespace = (value) => {
  if (value == null) return null

  const normalized = String(value)
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
    .replace(/&#39;|&apos;|&rsquo;|&#8217;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const normalizeEmploymentType = (value) => {
  const normalized = normalizeWhitespace(value)?.toLowerCase()
  if (!normalized) return null
  if (/intern/.test(normalized)) return 'Internship'
  if (/contract|consultant/.test(normalized)) return 'Contract'
  if (/part.?time/.test(normalized)) return 'Part-time'
  if (/full.?time/.test(normalized)) return 'Full-time'
  return normalizeWhitespace(value)
}

const normalizeLocation = (record = {}) => {
  const city = normalizeWhitespace(record.City)
  const state = normalizeWhitespace(record.State)
  const country = normalizeWhitespace(record.Country)
  const location = [city, state, country].filter(Boolean).join(', ') || null

  return { location, city, state, country }
}

const extractTitle = (html) => normalizeWhitespace(
  String(html ?? '').match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1],
)

const hasInputWithId = (html, id) =>
  new RegExp(`<input\\b(?=[^>]*\\bid=["']${id}["'])[^>]*>`, 'i').test(String(html ?? ''))

export const hasOfficialHomepageSignal = (html) => {
  const page = String(html ?? '')

  return /<title>\s*Accelerated Software\s*&(?:amp;)?\s*Development Company\s*\|\s*MulticoreWare\s*<\/title>/i.test(page)
    && /meta property=["']og:url["'] content=["']https:\/\/multicorewareinc\.com\/["']/i.test(page)
    && /meta property=["']og:site_name["'] content=["']MulticoreWare["']/i.test(page)
    && /href=["']https:\/\/multicorewareinc\.com\/careers\/["']/i.test(page)
}

export const hasOfficialCareersPageSignal = (html) => {
  const page = String(html ?? '')
  const title = extractTitle(page)?.toLowerCase() || ''

  return title.includes('careers at multicoreware')
    && title.includes('global technology')
    && title.includes('it jobs')
    && /meta property=["']og:url["'] content=["']https:\/\/multicorewareinc\.com\/careers\/["']/i.test(page)
    && /meta property=["']og:site_name["'] content=["']MulticoreWare["']/i.test(page)
    && /page_name["']?\s*:\s*["']Careers["']/i.test(page)
    && /source["']?\s*:\s*["']CareerSite["']/i.test(page)
    && /site["']?\s*:\s*["']https:\/\/multicorewareinc\.zohorecruit\.in["']/i.test(page)
}

export const hasOfficialPortalSignal = (html) => {
  const page = String(html ?? '')

  return /<title>\s*Careers at MulticoreWare Inc Pvt Ltd\s*<\/title>/i.test(page)
    && /meta property=["']og:url["'] content=["']https:\/\/multicorewareinc\.zohorecruit\.in\/jobs\/Careers["']/i.test(page)
    && /meta property=["']og:site_name["'] content=["']MulticoreWare Pvt Ltd["']/i.test(page)
    && hasInputWithId(page, 'pageJson')
    && hasInputWithId(page, 'moduleMeta')
    && hasInputWithId(page, 'jobs')
}

const isIndiaJob = (record = {}) => /india/i.test(normalizeWhitespace(record.Country) || '')

const isPublishedRecord = (record = {}) => record.Publish !== false

const isActivePublicVerificationPage = (html) => {
  try {
    const doc = readNativeDocument(html), head = activeHead(html)
    if (head.titles.length !== 1 || head.titles[0] !== 'Bot Verification') return false
    const forms = doc.nodes(node => node.tag === 'form' && node.attrs.id === 'lsrecaptcha-form')
    return forms.length === 1 && forms[0].attrs.method === 'POST'
      && forms[0].attrs.action === '/.lsrecap/recaptcha?'
      && doc.nodes(node => node.tag === 'altcha-widget' && node.attrs.id === 'altcha'
        && node.attrs.challengeurl === '/.lsrecap/recaptcha', forms[0]).length === 1
  } catch { return false }
}

const publicFailure = (url, status, responseUrl, challenge = false) => Object.assign(
  new Error(challenge ? `Multicoreware public verification challenge for ${url}` : `HTTP ${status} for ${url}`),
  { code: challenge ? 'MULTICOREWARE_PUBLIC_CHALLENGE' : 'MULTICOREWARE_PUBLIC_HTTP',
    status, httpStatus: status, requestedUrl: url, responseUrl,
    abortRetries: true, softFailure: true, upstreamOutage: true,
    failureKind: challenge || [401, 403, 407, 429].includes(status) ? 'public_access_denied' : 'upstream_http_error',
    sourceScopeComplete: false, lifecycleCleanupAllowed: false },
)

const assertNotPublicVerification = (html, url, status = null, responseUrl = null) => {
  if (isActivePublicVerificationPage(html)) throw publicFailure(url, status, responseUrl, true)
}

export const extractIndiaJobs = (payload) =>
  (Array.isArray(payload?.data) ? payload.data : [])
    .filter((record) => isPublishedRecord(record) && isIndiaJob(record))
    .map((record) => {
      const title = normalizeWhitespace(record.Posting_Title || record.Job_Opening_Name)
      const jobId = normalizeWhitespace(record.id)
      const sourceUrl = normalizeWhitespace(record.$url)
      const { location, city, state, country } = normalizeLocation(record)

      if (!title || !jobId || !sourceUrl || !location || !country) return null

      return {
        title,
        company: COMPANY,
        department: null,
        location,
        city,
        state,
        country,
        jobId,
        requisitionId: jobId,
        sourceUrl,
        applyUrl: sourceUrl,
        employmentType: normalizeEmploymentType(record.Job_Type),
        experienceRequired: null,
        minimumQualification: null,
        preferredQualification: null,
        requiredSkills: [],
        postingDate: normalizeWhitespace(record.Date_Opened),
        closingDate: null,
        jobDescription: normalizeWhitespace(record.Job_Description),
        remoteStatus: record.Remote_Job ? 'Remote' : 'On-site',
      }
    })
    .filter(Boolean)

const defaultFetchText = async (url) => {
  const response = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
  })

  if (!response.ok) {
    const error = publicFailure(url, response.status, response.url || null)
    await disposeResponseBody(response, { bestEffort: true })
    throw error
  }
  const html = await response.text()
  assertNotPublicVerification(html, url, response.status, response.url || null)
  return html
}

const defaultFetchJson = async (url) => {
  const response = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json,text/plain,*/*',
    },
  })

  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`)
  return response.json()
}

export const createMulticorewareScraper = ({
  maxJobs = Number.isInteger(config.maxJobs) ? config.maxJobs : null,
} = {}) => ({
  async run({
    fetchText = defaultFetchText,
    fetchJson = defaultFetchJson,
    now = () => new Date().toISOString(),
  } = {}) {
    const homepageHtml = await fetchText(HOMEPAGE_URL)
    assertNotPublicVerification(homepageHtml, HOMEPAGE_URL)
    if (!hasOfficialHomepageSignal(homepageHtml)) {
      throw new Error('Response is not the verified official Multicoreware homepage')
    }

    const careersPageHtml = await fetchText(CAREERS_PAGE_URL)
    assertNotPublicVerification(careersPageHtml, CAREERS_PAGE_URL)
    if (!hasOfficialCareersPageSignal(careersPageHtml)) {
      throw new Error('Response is not the verified official Multicoreware careers page')
    }

    const portalHtml = await fetchText(CAREERS_PORTAL_URL)
    assertNotPublicVerification(portalHtml, CAREERS_PORTAL_URL)
    if (!hasOfficialPortalSignal(portalHtml)) {
      throw new Error('Response is not the verified official Multicoreware careers portal')
    }

    const payload = await fetchJson(CAREERS_API_URL)
    if (payload?.code !== 'success' || !Array.isArray(payload?.data)) {
      throw new Error('Multicoreware public jobs API no longer returns the verified success payload')
    }

    const jobs = extractIndiaJobs(payload)
    const selectedJobs = maxJobs ? jobs.slice(0, maxJobs) : jobs

    return selectedJobs.map((job) => ({
      ...job,
      source: SOURCE,
      link: job.applyUrl || job.sourceUrl,
      scrapedAt: now(),
    }))
  },
})

export const run = async (options) => createMulticorewareScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  console.log(`Running Multicoreware scraper standalone (${isDryRun ? 'dry-run' : 'live'})...`)
  const jobs = await run()
  console.log(`\nTotal India jobs scraped: ${jobs.length}`)

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
    console.log(`Dry run - wrote ${jobs.length} jobs to jobs.json`)
  } else {
    const result = await saveToDB(jobs, SOURCE)
    console.log('DB result:', result)
    process.exit(0)
  }
}
