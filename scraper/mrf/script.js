import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { fetchJsonWithRetry } from '../../scraper-support/utils/fetch.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'mrf'
export const COMPANY = 'MRF Limited'
export const COMPANY_DOMAIN = 'mrftyres.com'
export const HOMEPAGE_URL = 'https://www.mrftyres.com/'
export const CAREERS_URL = 'https://www.mrftyres.com/careers'
export const CAREERS_PORTAL_URL = 'https://mrfconnect.mrfindia.net/'
export const JOBS_API_URL = 'https://mrfconnect.mrfindia.net/api/campusrequisition/getalloffcampuslink'
export const ATS_PLATFORM = 'official-company-careers'
export const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const CURRENT_HOMEPAGE_TITLE = 'Explore Best Car, Bike, Truck & Pickup Tyres | MRF Tyres'
const CURRENT_PORTAL_SHELL_SHA256 = 'f164285ba090c2aa1474921701bd2a509a8f24de08173040c56d76bc25d0c40c'
const CURRENT_PORTAL_PROGRAMS = [
  ['main-es2015.js', 'a9462520707deda71fb130c95898869aad74cc15db85c91a4aa2115de906e1f7'],
  ['runtime-es2015.js', '4d733038e8c46ccf49b67d15f018cf2e6a0a6d3ba554038aa7346568c7d131e9'],
  ['authentication-authentication-module-es2015.js', '67b3b6c0e520c937d954c228b2539d8bfea2c43285dcab98ada1a518842c8782'],
]

const buildNormalizedUrl = (value, baseUrl) => {
  try {
    return new URL(String(value ?? '').trim(), baseUrl).toString()
  } catch {
    return null
  }
}

const decodeHtmlEntities = (value) => String(value ?? '')
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/&#39;|&apos;|&rsquo;|&#8217;/gi, "'")
  .replace(/&ndash;|&mdash;|&#8211;|&#8212;/gi, '-')
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')

const normalizeWhitespace = (value) => {
  if (value == null) return null

  const normalized = decodeHtmlEntities(String(value))
    .replace(/[\u200B-\u200F\uFEFF]/g, '')
    .replace(/â€‹/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const cleanExtractedValue = (value) => normalizeWhitespace(value)
  ?.replace(/\s*\(As per the requirement sent to respective intitutes\)\s*/gi, '')
  ?.replace(/\(\s+/g, '(')
  ?.replace(/\s+\)/g, ')')
  ?.trim()
  || null

const stripHtmlToLines = (value) => {
  const normalized = decodeHtmlEntities(String(value ?? ''))
    .replace(/\r\n?/g, '\n')
    .replace(/<(br|\/p|\/div|\/li|\/ol|\/ul|\/h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<(p|div|li|ol|ul|h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  return normalized || null
}

const extractTemplateLines = (value) => {
  const text = stripHtmlToLines(value)
  if (!text) return []

  return text
    .split('\n')
    .map((line) => normalizeWhitespace(line))
    .filter(Boolean)
}

const extractLabeledValue = (lines, label) => {
  const pattern = new RegExp(`^${label}\\s*:\\s*(.+)$`, 'i')

  for (const line of lines) {
    const match = line.match(pattern)
    if (match) {
      return cleanExtractedValue(match[1])
    }
  }

  return null
}

const determineRecruitmentMode = (lines) => {
  const text = lines.join(' ')

  if (/off[\s-]?campus/i.test(text)) return 'Off-Campus Recruitment'
  if (/campus drive|campus recruitment|campus requirement/i.test(text)) return 'Campus Drive'
  return 'Recruitment'
}

const buildTitle = (record, lines) => {
  const positions = extractLabeledValue(lines, 'Positions')
  const courseName = normalizeWhitespace(record.courseName)
  const yearName = normalizeWhitespace(record.campusYearName)
  const baseTitle = positions || determineRecruitmentMode(lines)
  const suffix = `${courseName || 'Registration'}${yearName ? ` (${yearName})` : ''}`

  return normalizeWhitespace(`${baseTitle} - ${suffix}`)
}

const buildLocation = (lines) => {
  const text = lines.join(' ')
  if (/pan india/i.test(text)) return 'Pan India'
  return 'India'
}

const parsePostingDate = (value) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) return null

  const match = normalized.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!match) return null

  const [, day, month, year] = match
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
}

const buildDescription = (lines) => {
  if (lines.length === 0) return null

  const intro = lines[0]
  const positions = extractLabeledValue(lines, 'Positions')
  const qualification = extractLabeledValue(lines, 'Qualification')
  const stream = extractLabeledValue(lines, 'Stream')

  const filteredBodyLines = lines.filter((line, index) => {
    if (index === 0) return false
    return !/^positions\s*:/i.test(line)
      && !/^qualification\s*:/i.test(line)
      && !/^stream\s*:/i.test(line)
  })

  const detailLines = []

  if (positions) {
    detailLines.push('POSITIONS:')
    detailLines.push(positions)
  }

  if (qualification) detailLines.push(`Qualification: ${qualification}`)
  if (stream) detailLines.push(`Stream: ${stream}`)
  detailLines.push(...filteredBodyLines)

  return detailLines.length > 0
    ? `${intro}\n\n${detailLines.join('\n')}`
    : intro
}

const buildJobFromRecord = (record) => {
  const lines = extractTemplateLines(record.campusTemplate)
  const applyUrl = buildNormalizedUrl(record.campusLink, CAREERS_PORTAL_URL)
  const jobId = normalizeWhitespace(record.campusLinkId)
  const postingDate = parsePostingDate(record.createdOn)
  const title = buildTitle(record, lines)

  if (!applyUrl || !jobId || !postingDate || !title) {
    throw new Error('MRF verified public careers API no longer exposes the required registration fields')
  }

  return {
    title,
    company: COMPANY,
    department: cleanExtractedValue(extractLabeledValue(lines, 'Positions')),
    location: buildLocation(lines),
    city: null,
    country: 'India',
    jobId,
    requisitionId: jobId,
    sourceUrl: applyUrl,
    applyUrl,
    employmentType: 'Full-time',
    experienceRequired: null,
    minimumQualification: cleanExtractedValue(
      extractLabeledValue(lines, 'Qualification') || normalizeWhitespace(record.courseName),
    ),
    preferredQualification: null,
    requiredSkills: [],
    postingDate,
    closingDate: null,
    jobDescription: buildDescription(lines),
    companyCareerPage: CAREERS_URL,
    companyDomain: COMPANY_DOMAIN,
    atsPlatform: ATS_PLATFORM,
  }
}

const getFeedEntries = (payload) => {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.value)) return payload.value
  return null
}

export const buildApiRequestBody = () => ({
  campusCourseId: null,
  campusYearId: 0,
  createdBy: 0,
  campusLinkId: null,
})

export const buildPublicHeaders = () => ({
  Accept: 'application/json,text/plain,*/*',
  'Content-Type': 'application/json',
  'User-Agent': USER_AGENT,
})

const hasHistoricalHomepageSignal = (html) => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)?.toLowerCase() || ''

  return /<title>\s*car tyres \| bike tyres by official website of mrf tyres\s*<\/title>/i.test(rawHtml)
    && rawHtml.includes('https://mrfconnect.mrfindia.net')
    && normalized.includes('mrf is the largest manufacturer of tyres in india')
}

const hasCurrentHomepageSignal = (html) => {
  try {
    const { titles } = activeHead(html)
    if (titles.length !== 1 || titles[0] !== CURRENT_HOMEPAGE_TITLE) return false
    const doc = readNativeDocument(html)
    const canonicals = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
    if (canonicals.length !== 1 || canonicals[0].attrs.href !== HOMEPAGE_URL || doc.nodes(node => node.tag === 'base').length) return false
    const corporations = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json' && !node.attrs.src)
      .map(node => JSON.parse(node.raw)).filter(model => model?.['@type'] === 'Corporation')
    if (corporations.length !== 1 || corporations[0].name !== 'MRF Tyres'
      || corporations[0].legalName !== COMPANY || corporations[0].url !== HOMEPAGE_URL) return false
    const careers = doc.nodes(node => node.tag === 'a' && !node.attrs.onclick && node.attrs['aria-disabled'] !== 'true'
      && !Object.hasOwn(node.attrs, 'disabled') && doc.text(node) === 'Careers')
    return careers.length > 0 && careers.every(node => node.attrs.href
      && buildNormalizedUrl(node.attrs.href, HOMEPAGE_URL) === CAREERS_PORTAL_URL)
  } catch {
    return false
  }
}

export const hasOfficialHomepageSignal = html => hasCurrentHomepageSignal(html) || hasHistoricalHomepageSignal(html)

export const hasOfficialCareersShell = (html) => {
  const rawHtml = String(html ?? '')

  return /<title>\s*mrf connect us\s*<\/title>/i.test(rawHtml)
    && /<app-root><\/app-root>/i.test(rawHtml)
    && /main-es2015\.js|main-es5\.js/i.test(rawHtml)
  }

export const extractActiveJobs = (payload) => {
  const entries = getFeedEntries(payload)
  if (!entries) return []

  return entries
    .filter((entry) => Number(entry?.disableStatus) === 0)
    .map((entry) => buildJobFromRecord(entry))
}

const defaultFetchPage = async (url, { signal, manualRedirect = false, program = false } = {}) => {
  const headers = {
    'User-Agent': USER_AGENT,
    Accept: program ? 'application/javascript,*/*;q=0.8' : 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  }
  if (manualRedirect) {
    const page = await boundedDeclaredPublicGet(url, {
      signal, timeoutMs: 15000, overflowError: new Error('MRF current careers response exceeds its body budget'),
      fetchImpl: (target, options) => fetch(target, { ...options, credentials: 'omit', headers }),
    })
    return { status: page.status, url: page.url, headers: page.headers, html: Buffer.from(page.bodyBase64, 'base64').toString('utf8') }
  }
  const response = await fetch(url, { signal, headers })

  return {
    status: response.status,
    url: response.url,
    headers: { 'cf-mitigated': response.headers.get('cf-mitigated') },
    html: await response.text(),
  }
}

const defaultFetchJson = (url, options = {}) => fetchJsonWithRetry(url, {
  ...options,
  headers: options.headers,
  label: SOURCE,
  timeoutMs: 15000,
})

const digest = text => typeof text === 'string' ? createHash('sha256').update(text).digest('hex') : null

const verifyPortalResponse = (page, url, expectedDigest) => {
  if (page.status !== 200 || page.url !== url || page.headers?.['cf-mitigated'] === 'challenge') {
    throw Object.assign(new Error(`MRF current careers response is unavailable: HTTP ${page.status}`), {
      status: page.status, abortRetries: true, lifecycleCleanupAllowed: false,
    })
  }
  if (digest(page.html) !== expectedDigest) throw new Error('MRF reviewed current careers program changed')
}

export const createMrfScraper = ({
  now = () => new Date().toISOString(),
} = {}) => ({
  async run({
    fetchPage = defaultFetchPage,
    fetchJson = defaultFetchJson,
    signal,
  } = {}) {
    signal?.throwIfAborted()
    const homepage = await fetchPage(HOMEPAGE_URL, { signal })
    signal?.throwIfAborted()
    const currentHomepage = homepage.url === HOMEPAGE_URL && hasCurrentHomepageSignal(homepage.html)
    if (homepage.status !== 200 || homepage.headers?.['cf-mitigated'] === 'challenge'
      || (!currentHomepage && !hasHistoricalHomepageSignal(homepage.html))) {
      throw new Error('MRF verified official homepage no longer matches the known first-party surface')
    }

    const careersPage = await fetchPage(currentHomepage ? CAREERS_PORTAL_URL : CAREERS_URL, { signal, manualRedirect: currentHomepage })
    signal?.throwIfAborted()
    if (currentHomepage || digest(careersPage.html) === CURRENT_PORTAL_SHELL_SHA256) {
      verifyPortalResponse(careersPage, CAREERS_PORTAL_URL, CURRENT_PORTAL_SHELL_SHA256)
      // These reviewed programs start at sign-in and expose account creation.
      // The separate registration route does not establish a vacancy inventory.
      for (const [path, sha256] of CURRENT_PORTAL_PROGRAMS) {
        const url = new URL(path, CAREERS_PORTAL_URL).href
        const program = await fetchPage(url, { signal, manualRedirect: true, program: true })
        signal?.throwIfAborted()
        verifyPortalResponse(program, url, sha256)
      }
      return attachInventoryEvidence([], {
        status: 'coverage-gap', surface: CAREERS_PORTAL_URL, firstParty: true, listingComplete: false,
        lifecycleCleanupAllowed: false, reportedTotal: null, indiaFacetCount: null, pagesFetched: 1,
        verifiedAt: now(), reason: 'current-mrf-portal-sign-in-required',
      })
    }
    if (
      careersPage.status !== 200
      || !careersPage.url.startsWith(CAREERS_PORTAL_URL)
      || !hasOfficialCareersShell(careersPage.html)
    ) {
      throw new Error('MRF verified official careers portal no longer matches the known first-party surface')
    }

    const payload = await fetchJson(JOBS_API_URL, {
      method: 'POST',
      headers: buildPublicHeaders(),
      body: JSON.stringify(buildApiRequestBody()),
      ...(signal ? { signal } : {}),
    })
    signal?.throwIfAborted()

    const entries = getFeedEntries(payload)
    if (!entries) {
      throw new Error('MRF verified public careers API no longer returns the known campus requisition feed')
    }

    const scrapedAt = now()

    return extractActiveJobs(entries).map((job) => ({
      ...job,
      source: SOURCE,
      link: job.applyUrl || job.sourceUrl,
      scrapedAt,
    }))
  },
})

export const run = async (options = {}) => createMrfScraper().run(options)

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
