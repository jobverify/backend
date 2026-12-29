import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { normalizeCity } from '../../scraper-support/utils/cityNormalizer.js'
import { loadConfig } from '../../scraper-support/utils/loadConfig.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import ORBITOUCH_CATALOG from './catalog.js'
import reviewedPagination from './reviewedPagination.json' with { type: 'json' }

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const config = loadConfig(currentDir)

export const PROVIDER_METADATA = ORBITOUCH_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const JOBS_URL = PROVIDER_METADATA.companyCareerPage
export const SUBMIT_CV_URL = PROVIDER_METADATA.submitCvUrl
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn

const USER_AGENT = 'Mozilla/5.0 (compatible; Jobverify scraper)'
const CURRENT_BOARD_TITLE = 'Jobs (List) | OrbiTouch HR'

const decodeHtmlEntities = (value) => String(value ?? '')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;/gi, '"')
  .replace(/&#39;|&apos;/gi, "'")
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))

const stripHtml = (value) => decodeHtmlEntities(value)
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<(br|\/p|\/div|\/li|\/h[1-6])\b[^>]*>/gi, '\n')
  .replace(/<li\b[^>]*>/gi, ' ')
  .replace(/<p\b[^>]*>/gi, '\n')
  .replace(/<[^>]+>/g, ' ')

const normalizeWhitespace = (value) => stripHtml(value)
  .replace(/[\u2018\u2019]/g, "'")
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const normalizeEmploymentType = (value) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) return null

  if (/^full[\s-]?time$/i.test(normalized)) return 'Full-time'
  if (/^part[\s-]?time$/i.test(normalized)) return 'Part-time'
  if (/^contract$/i.test(normalized)) return 'Contract'
  if (/^intern(ship)?$/i.test(normalized)) return 'Internship'
  return normalized
}

const normalizeWorkModel = (value) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) return null

  if (/^on[\s-]?site$/i.test(normalized)) return 'Onsite'
  if (/^hybrid$/i.test(normalized)) return 'Hybrid'
  if (/^remote$/i.test(normalized)) return 'Remote'
  return normalized
}

const normalizeExperience = (value) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) return null

  return normalized
    .replace(/\s*\+\s*/g, '+')
    .replace(/\s*-\s*/g, '-')
    .replace(/([0-9.+-]+)(years?)/i, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
}

const getJobIdFromUrl = (url) => {
  try {
    return new URL(url).pathname.split('/').filter(Boolean).pop() || null
  } catch {
    return null
  }
}

const normalizeTitleKey = (value) => normalizeWhitespace(value)?.toLowerCase() || null
const isExactRoleUrl = (url) => /^https:\/\/www\.orbitouch-hr\.com\/jobs\/[A-Za-z0-9()%_-]+$/.test(url)

export const hasOfficialJobsBoardSignal = (html = '') => {
  const page = String(html ?? '')
  const text = normalizeWhitespace(page)

  return Boolean(currentBoardSnapshot(page)) || /<title>\s*Jobs \(List\) \| orbitouch-hr\s*<\/title>/i.test(page)
    && text.includes('Job Listings')
    && text.includes('Number of jobs found')
    && text.includes('OrbiTouch Outsourcing Private Limited')
}

export const buildJobUrlFromTitle = (title) => {
  const rawTitle = String(title ?? '')
  if (!rawTitle) return null

  const slug = rawTitle.toLowerCase().replace(/\s/g, '-')
  return new URL(`/jobs/${slug}`, HOMEPAGE_URL).toString()
}

export const extractAllJobTitles = (html = '') => {
  const match = String(html ?? '').match(
    /"fieldName":"title","role":"userInputFilterDropdownRole","options":\[(.*?)\]/,
  )

  if (!match) return []

  return [...match[1].matchAll(/"((?:\\.|[^"\\])*)"/g)]
    .map((titleMatch) => JSON.parse(`"${titleMatch[1]}"`))
}

export const extractVisibleListings = (html = '') => [...String(html ?? '').matchAll(
  /<h2[^>]*>\s*<span[^>]*>([\s\S]*?)<\/span>\s*<\/h2>[\s\S]*?<p[^>]*>\s*<span[^>]*>([\s\S]*?)<\/span>\s*<\/p>[\s\S]*?<a[^>]+href="(https:\/\/www\.orbitouch-hr\.com\/jobs\/[^"]+)"[^>]*>[\s\S]*?View Job[\s\S]*?<\/a>/gi,
)].map((match) => {
  const title = normalizeWhitespace(match[1])
  const location = normalizeWhitespace(match[2])
  const sourceUrl = normalizeWhitespace(match[3])
  const jobId = getJobIdFromUrl(sourceUrl)

  if (!title || !location || !sourceUrl || !jobId) return null

  return {
    title,
    location,
    sourceUrl,
    applyUrl: sourceUrl,
    jobId,
    requisitionId: jobId,
  }
}).filter(Boolean)

const extractTitle = (html, listing = {}) =>
  normalizeWhitespace(String(html ?? '').match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1])
  || normalizeWhitespace(String(html ?? '').match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1])
  || normalizeWhitespace(listing.title)
  || null

export const extractJobDetail = (html = '', listing = {}) => {
  const text = normalizeWhitespace(html)
  const title = extractTitle(html, listing)
  const detailMatch = text.match(
    /Apply Now\s+(.+?)\s+Job Type\s+(.+?)\s+Workspace\s+(.+?)\s+About the Role\s+(.+?)(?:\s+Apply Now\s+Want to learn more\b|\s+Want to learn more\b|$)/i,
  )

  const location = detailMatch?.[1] ? normalizeWhitespace(detailMatch[1]) : normalizeWhitespace(listing.location)
  const employmentType = detailMatch?.[2] ? normalizeEmploymentType(detailMatch[2]) : null
  const workModel = detailMatch?.[3] ? normalizeWorkModel(detailMatch[3]) : null
  const description = detailMatch?.[4] ? normalizeWhitespace(detailMatch[4]) : null
  const experience = normalizeExperience(
    description?.match(/Experience[-:\s]+([0-9][0-9+.\- ]*years?)/i)?.[1] ?? null,
  )
  const minimumQualification = normalizeWhitespace(
    description?.match(/Qualification[-:\s]+([^]+?)(?:\s+(?:Minimum|Experience|Responsibilities|Want to learn more|$))/i)?.[1] ?? null,
  )
  const sourceUrl = listing.sourceUrl || null
  const jobId = listing.jobId || getJobIdFromUrl(sourceUrl)

  return {
    title,
    company: COMPANY,
    department: null,
    location: location || null,
    city: location ? normalizeCity(location.split(',')[0]) : null,
    country: 'India',
    jobId,
    requisitionId: listing.requisitionId || jobId,
    sourceUrl,
    applyUrl: listing.applyUrl || sourceUrl,
    employmentType,
    experienceRequired: experience,
    minimumQualification,
    preferredQualification: null,
    requiredSkills: [],
    postingDate: null,
    closingDate: null,
    jobDescription: description,
    workModel,
  }
}

const defaultFetchText = (url, { signal } = {}) => fetchTextWithRetry(url, {
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  },
  label: 'orbitouch-html',
  timeoutMs: 15000,
  redirect: 'manual',
  signal,
})

const currentPublisherDocument = (html, url) => {
  const doc = readNativeDocument(html)
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const publisher = doc.nodes(node => node.tag === 'meta' && node.attrs.property === 'og:site_name')
  return canonical.length === 1 && canonical[0].attrs.href === url
    && publisher.length === 1 && publisher[0].attrs.content === 'OrbiTouch HR' ? doc : null
}

const currentBoardSnapshot = (html) => {
  const doc = currentPublisherDocument(html, JOBS_URL)
  const { titles: headTitles } = activeHead(html)
  if (!doc || headTitles.length !== 1 || headTitles[0] !== CURRENT_BOARD_TITLE
    || doc.nodes(node => node.tag === 'h1' && doc.text(node) === 'Job Listings').length !== 1) return null

  const counts = doc.nodes(node => node.attrs.id === 'comp-lxtz5j1h1').map(node => doc.text(node))
  const warmup = doc.nodes(node => node.tag === 'script' && node.attrs.id === 'wix-warmup-data'
    && node.attrs.type === 'application/json')
  if (counts.length !== 1 || !/^[1-9]\d{0,2}$/.test(counts[0]) || warmup.length !== 1) return null
  const reportedTotal = Number(counts[0])
  const titles = extractAllJobTitles(warmup[0].raw).map(normalizeTitleKey)
  const cards = extractVisibleListings(html)
  const liveLinks = new Set(doc.nodes(node => node.tag === 'a' && doc.text(node) === 'View Job').map(node => node.attrs.href))
  if (titles.length !== reportedTotal || titles.some(title => !title) || new Set(titles).size !== titles.length
    || !cards.length || cards.length > 50 || cards.length !== liveLinks.size
    || new Set(cards.map(card => card.jobId)).size !== cards.length
    || cards.some(card => !liveLinks.has(card.sourceUrl) || !titles.includes(normalizeTitleKey(card.title))
      || !isExactRoleUrl(card.sourceUrl))) return null

  // Follow verified second-page links only while their titles remain active in the current Wix board.
  const visibleTitles = new Set(cards.map(card => normalizeTitleKey(card.title)))
  const visibleUrls = new Set(cards.map(card => card.sourceUrl))
  if (visibleTitles.size !== cards.length) return null
  for (const role of reviewedPagination.roles) {
    const title = normalizeTitleKey(role.title)
    if (!titles.includes(title) || visibleTitles.has(title) || visibleUrls.has(role.sourceUrl) || !isExactRoleUrl(role.sourceUrl)) continue
    const jobId = getJobIdFromUrl(role.sourceUrl)
    cards.push({ title: role.title, location: role.location, sourceUrl: role.sourceUrl,
      applyUrl: role.sourceUrl, jobId, requisitionId: jobId })
  }

  const structured = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')
  // The current board publishes an expired posting even though its SEO object contains invalid JSON.
  // A matching old claim holds that title until the employer reconciles its own evidence.
  const datedClaims = structured.map(node => node.raw).filter(value => /"@type"\s*:\s*"JobPosting"/.test(value))
    .map(value => ({
      title: normalizeTitleKey(value.match(/"title"\s*:\s*"([^"\\]+)"/)?.[1]),
      validThrough: value.match(/"validThrough"\s*:\s*"(\d{4}-\d{2}-\d{2})"/)?.[1] ?? null,
    })).filter(claim => claim.title && claim.validThrough)

  return { reportedTotal, titles: titles.sort(), cards, datedClaims }
}

const currentRole = (html, card) => {
  const doc = currentPublisherDocument(html, card.sourceUrl)
  const { titles } = activeHead(html)
  if (!doc || titles.length !== 1 || normalizeTitleKey(titles[0]) !== normalizeTitleKey(card.title)
    || doc.nodes(node => node.tag === 'h1' && normalizeTitleKey(doc.text(node)) === normalizeTitleKey(card.title)).length !== 1
    || !doc.nodes(node => node.tag === 'a' && doc.text(node) === 'Apply Now'
      && /^mailto:hello@orbitouch-hr\.com(?:\?|$)/i.test(node.attrs.href ?? '')).length) return null
  const detail = extractJobDetail(html, card)
  return detail.location === card.location && /,\s*India$/i.test(card.location)
    && detail.jobDescription?.length >= 100 ? { ...detail, sourceDetailComplete: true } : null
}

const checkedPage = (html) => {
  if (/<title>\s*(?:just a moment|access denied)|cf-chl-|challenge-platform|verify you are human/i.test(html)) {
    throw Object.assign(Error('OrbiTouch public page presented an access challenge'), {
      status: 403, failureKind: 'blocked_or_access_denied', softFailure: true, abortRetries: true, lifecycleCleanupAllowed: false,
    })
  }
  return html
}

const currentCoverageError = (message) => Object.assign(Error(message), {
  failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
})

const runCurrentBoard = async (html, read, maxJobs, now) => {
  const opening = currentBoardSnapshot(html)
  if (!opening) throw currentCoverageError('OrbiTouch current public jobs listing did not match the reviewed publisher')

  const jobs = []
  const scrapedAt = now()
  for (const card of opening.cards) {
    let detail
    try {
      detail = currentRole(await read(card.sourceUrl), card)
    } catch (error) {
      if ([404, 410].includes(error?.status)) continue
      throw error
    }
    if (!detail || opening.datedClaims.some(claim => claim.title === normalizeTitleKey(card.title)
      && Date.parse(claim.validThrough + 'T23:59:59.999Z') < Date.parse(scrapedAt))) continue
    jobs.push({ ...detail, source: SOURCE, link: detail.applyUrl, scrapedAt, sourceListingComplete: false })
    if (maxJobs && jobs.length >= maxJobs) break
  }

  const closing = currentBoardSnapshot(await read(JOBS_URL))
  if (JSON.stringify(closing) !== JSON.stringify(opening)) {
    throw currentCoverageError('OrbiTouch current public jobs listing changed during verification')
  }
  attachSourceObservationEvidence(jobs, { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: opening.cards.length,
    observedVacancyCount: opening.cards.length, sourceScopeComplete: false })
  return attachInventoryEvidence(jobs, { status: 'discovery-only', surface: JOBS_URL, firstParty: true,
    listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 1, reportedTotal: opening.reportedTotal,
    indiaFacetCount: null, verifiedAt: scrapedAt, reason: 'orbitouch-only-directly-published-verified-role-links' })
}

export const createOrbiTouchScraper = ({
  maxJobs = Number.isInteger(config.maxJobs) ? config.maxJobs : null,
  now: defaultNow = () => new Date().toISOString(),
} = {}) => ({
  async run({ fetchText = defaultFetchText, now = defaultNow, signal } = {}) {
    const read = async (url) => checkedPage(await fetchText(url, { signal }))
    const listHtml = await read(JOBS_URL)
    if (activeHead(listHtml).titles.includes(CURRENT_BOARD_TITLE)) return runCurrentBoard(listHtml, read, maxJobs, now)
    if (!hasOfficialJobsBoardSignal(listHtml)) {
      throw new Error('OrbiTouch verified official jobs board no longer matches the trusted first-party surface')
    }

    const visibleListings = extractVisibleListings(listHtml)
    const titleOptions = extractAllJobTitles(listHtml)
    if (visibleListings.length === 0 || titleOptions.length === 0) {
      throw new Error('OrbiTouch verified official jobs board no longer exposes the expected job listing contract')
    }

    const visibleByTitle = new Map(
      visibleListings.map((listing) => [normalizeTitleKey(listing.title), listing]),
    )

    const jobs = []
    const seenJobIds = new Set()

    for (const rawTitle of titleOptions) {
      const titleKey = normalizeTitleKey(rawTitle)
      if (!titleKey) continue

      const listing = visibleByTitle.get(titleKey) || (() => {
        const sourceUrl = buildJobUrlFromTitle(rawTitle)
        const jobId = getJobIdFromUrl(sourceUrl)

        return {
          title: normalizeWhitespace(rawTitle),
          location: null,
          sourceUrl,
          applyUrl: sourceUrl,
          jobId,
          requisitionId: jobId,
        }
      })()

      if (!listing.jobId || seenJobIds.has(listing.jobId)) continue
      seenJobIds.add(listing.jobId)

      const detailHtml = await read(listing.sourceUrl)
      const detail = extractJobDetail(detailHtml, listing)

      jobs.push({
        ...detail,
        source: SOURCE,
        link: detail.applyUrl || detail.sourceUrl,
        scrapedAt: now(),
      })

      if (maxJobs && jobs.length >= maxJobs) {
        return jobs
      }
    }

    return jobs
  },
})

export const run = async (options = {}) => createOrbiTouchScraper(options).run(options)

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
