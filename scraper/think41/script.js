import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { normalizeCity } from '../../scraper-support/utils/cityNormalizer.js'
import { CANONICAL_CITIES } from '../../scraper-support/utils/cities.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'think41'
export const COMPANY = 'Think41'
export const CAREERS_PAGE_URL = 'https://www.think41.com/careers2'
export const JOBS_API_URL = 'https://www.think41.com/jobs'
export const CURRENT_HOME_URL = 'https://www.think41.com/'
export const CURRENT_CAREERS_URL = 'https://www.think41.com/careers'
export const CURRENT_CAREERS_CLIENT_URL = 'https://www.think41.com/main.js'
const currentClientSha256 = 'e52d2001aaeaa69f492eb389c2613bb4d512f31ea4fe4d9bd93590aebb0f40f0'

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const normalizeWhitespace = (value) => {
  if (value == null) return null

  const normalized = String(value)
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const normalizeLocationKey = (value) => normalizeWhitespace(value)
  ?.toLowerCase()
  .replace(/\([^)]*\)/g, ' ')
  .replace(/[^a-z\s,/-]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim() || null

export const isIndiaLocation = (value) => {
  const normalized = normalizeLocationKey(value)
  if (!normalized) return false
  if (/\bindia\b/i.test(normalized)) return true

  if (CANONICAL_CITIES[normalized]) return true

  return Object.keys(CANONICAL_CITIES).some((cityKey) => normalized.includes(cityKey))
}

const normalizeLocation = (value) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) return null
  if (/\bindia\b/i.test(normalized)) return normalized
  return `${normalized}, India`
}

const extractCity = (value) => {
  const normalized = normalizeWhitespace(value)
  if (!normalized) return null

  const [primaryLocation] = normalized.split(',').map((part) => part.trim()).filter(Boolean)
  return normalizeCity(primaryLocation || normalized)
}

const toStringId = (value) => {
  if (value == null) return null
  const normalized = String(value).trim()
  return normalized || null
}

export const assertOfficialJobsFeed = (payload) => {
  if (!Array.isArray(payload)) {
    throw new Error('official Think41 jobs feed no longer returns the verified public array payload')
  }

  return payload
}

export const extractIndiaJobs = (payload) => assertOfficialJobsFeed(payload)
  .map((record) => {
    const title = normalizeWhitespace(record?.title)
    const jobId = toStringId(record?.id)
    const rawLocation = normalizeWhitespace(record?.job_location)
    const applyUrl = normalizeWhitespace(record?.link)

    if (!title || !jobId || !rawLocation || !applyUrl) return null
    if (!isIndiaLocation(rawLocation)) return null

    return {
      title,
      company: COMPANY,
      department: null,
      location: normalizeLocation(rawLocation),
      city: extractCity(rawLocation),
      state: null,
      country: 'India',
      jobId,
      requisitionId: jobId,
      sourceUrl: CAREERS_PAGE_URL,
      applyUrl,
      employmentType: normalizeWhitespace(record?.job_type),
      experienceRequired: normalizeWhitespace(record?.yoe),
      minimumQualification: null,
      preferredQualification: null,
      requiredSkills: [],
      postingDate: null,
      closingDate: null,
      jobDescription: null,
    }
  })
  .filter(Boolean)

const defaultFetchPage = async (url, { signal } = {}) => {
  const deadline = AbortSignal.timeout(15000)
  const response = await fetch(url, {
    method: 'GET', redirect: 'manual', credentials: 'omit',
    signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
    headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/javascript,*/*' },
  })
  return { status: response.status, url: response.url, text: await response.text() }
}

const coverageError = (message, status) => Object.assign(Error(message), {
  failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
  ...(Number.isInteger(status) ? { status } : {}),
})

const readCurrentPublisher = (page, url) => {
  if (page.status !== 200 || page.url !== url) throw coverageError('Think41 current publisher is unavailable', page.status)
  const { titles } = activeHead(page.text)
  const doc = readNativeDocument(page.text)
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const menu = doc.nodes(node => node.tag === 'a' && node.attrs['data-page'] === 'careers'
    && node.attrs.href === '#careers-page' && doc.text(node) === 'Careers')
  const scripts = doc.nodes(node => node.tag === 'script' && node.attrs.src === 'main.js')
  if (titles.length !== 1 || titles[0] !== 'Think41 | Applied AI for Business Outcomes'
    || canonical.length !== 1 || canonical[0].attrs.href !== 'https://think41.com/' || !menu.length || scripts.length !== 1) {
    throw coverageError('Think41 current careers declaration changed')
  }
  return page.text
}

export const extractReviewedCareerCards = (html) => {
  // The current navigation program reveals this exact public panel.
  const hiddenPanel = '<div class="careers-page" id="careers-page" hidden>'
  if (html.split(hiddenPanel).length !== 2) throw coverageError('Think41 current careers panel changed')
  const visiblePanel = hiddenPanel.replace(' hidden', '')
  const doc = readNativeDocument(html.replace(hiddenPanel, visiblePanel))
  const parent = doc.nodes(node => node.tag === 'div' && node.attrs.id === 'careers-page')
  const lists = parent.length === 1 ? doc.nodes(node => node.attrs.id === 'jobListP', parent[0]) : []
  if (lists.length !== 1) throw coverageError('Think41 current careers list changed')
  const cards = doc.nodes(node => node.tag === 'article' && doc.hasClass(node, 'job'), lists[0]).map(card => {
    const titles = doc.nodes(node => node.tag === 'h3', card).map(doc.text)
    const labels = doc.nodes(node => node.tag === 'li', card).map(doc.text)
    const targets = doc.nodes(node => node.tag === 'a' && doc.hasClass(node, 'job-apply'), card)
    if (titles.length !== 1 || !titles[0] || !card.attrs['data-dept'] || targets.length !== 1
      || !URL.canParse(targets[0].attrs.href) || new URL(targets[0].attrs.href).protocol !== 'https:') {
      throw coverageError('Think41 currently displayed role evidence changed')
    }
    return { title: titles[0], department: card.attrs['data-dept'], labels, declaredApplicationUrl: targets[0].attrs.href }
  })
  if (new Set(cards.map(card => card.title)).size !== cards.length) throw coverageError('Think41 currently displayed roles contain duplicate titles')
  return cards
}

const runCurrentCareers = async (read, now) => {
  const home = readCurrentPublisher(await read(CURRENT_HOME_URL), CURRENT_HOME_URL)
  const client = await read(CURRENT_CAREERS_CLIENT_URL)
  if (client.status !== 200 || client.url !== CURRENT_CAREERS_CLIENT_URL
    || createHash('sha256').update(client.text).digest('hex') !== currentClientSha256) {
    throw coverageError('Think41 current careers navigation program changed')
  }
  const careers = readCurrentPublisher(await read(CURRENT_CAREERS_URL), CURRENT_CAREERS_URL)
  const jobs = []
  const cards = extractReviewedCareerCards(careers)
  if (JSON.stringify(extractReviewedCareerCards(home)) !== JSON.stringify(cards)) {
    throw coverageError('Think41 currently displayed vacancies changed between employer pages')
  }
  attachSourceObservationEvidence(jobs, { source: SOURCE, recordKind: 'vacancy-rows',
    observedRecordCount: cards.length, observedVacancyCount: cards.length, sourceScopeComplete: false })
  return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: CURRENT_CAREERS_URL, firstParty: true,
    listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 2, reportedTotal: null,
    indiaFacetCount: null, verifiedAt: now(), reason: 'think41-current-role-cards-without-verified-worksite-and-criteria' })
}

export const createThink41Scraper = ({
  maxJobs = null,
  now = () => new Date().toISOString(),
} = {}) => ({
  async run({ fetchJson, fetchPage = defaultFetchPage, now: overrideNow, signal } = {}) {
    if (!fetchJson) return runCurrentCareers(url => fetchPage(url, { signal }), overrideNow || now)
    const jobs = extractIndiaJobs(await fetchJson(JOBS_API_URL))
    const selectedJobs = Number.isFinite(maxJobs) ? jobs.slice(0, maxJobs) : jobs
    const scrapedAt = (overrideNow || now)()

    return selectedJobs.map((job) => ({
      ...job,
      source: SOURCE,
      link: job.applyUrl || job.sourceUrl,
      scrapedAt,
    }))
  },
})

export const run = async (options = {}) => createThink41Scraper(options).run(options)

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
