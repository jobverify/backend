import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'

import { fetchBrainstormPage } from './currentRead20261220.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = 'brainstormforce'
export const COMPANY = 'Brainstorm Force'
export const VERIFIED_ON = '2026-07-25'
export const CAREERS_URL = 'https://brainstormforce.com/join/'
export const JOB_PAGE_PREFIX = 'https://brainstormforce.com/join/'
export const APPLICATION_FORMS_BASE_URL = 'https://forms.brainstormforce.com/'
export const DISPOSITION =
  'verified-first-party-careers-page-plus-public-job-pages-and-branded-application-forms'
export const VERIFIED_SURFACE_SUMMARY =
  'Verified on Saturday, July 25, 2026 that https://brainstormforce.com/join/ was the live exact-name Brainstorm Force careers surface, that it exposed public same-origin role pages under https://brainstormforce.com/join/, and that current India-targeted roles with working detail pages including Product Manager and Senior Laravel Developer handed applicants to Brainstorm Force application forms on https://forms.brainstormforce.com/. This scraper validates the verified first-party careers surface, keeps only India-tagged listings, and excludes stale cards that redirect away from their advertised detail pages.'

const USER_AGENT = 'Mozilla/5.0 (compatible; Jobverify/1.0)'

const REQUIRED_SURFACE_PATTERNS = [
  /<title>\s*Join\s*-\s*Brainstorm Force\s*<\/title>/i,
  /<link[^>]+rel=["']canonical["'][^>]+href=["']https:\/\/brainstormforce\.com\/join\/["']/i,
  /\bLet(?:’|')s Build the Future of Digital Business Together\b/i,
  /\bWork Remotely From Anywhere\b/i,
  /\bApply Now\b/i,
]

const APPLY_URL_PATTERN =
  /<a[^>]+href="(https:\/\/forms\.brainstormforce\.com\/[^"#\s<>]+)"[^>]*aria-label="Apply Now"/i

const DETAIL_TITLE_PATTERN = /<h1[^>]*>\s*(?:<div[^>]*>)?\s*([\s\S]*?)\s*(?:<\/div>)?\s*<\/h1>/i

const decodeHtml = (value = '') =>
  String(value)
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
    .replace(/&#39;|&apos;|&rsquo;|&#8217;|&#x27;/gi, "'")
    .replace(/&#8211;|&ndash;/gi, '-')
    .replace(/&#8212;|&mdash;/gi, '-')
    .replace(/[\u200b-\u200d\u2060\ufeff]/g, '')

const normalizeWhitespace = (value) => {
  if (value == null) return null

  const normalized = decodeHtml(String(value))
    .replace(/\u00a0/g, ' ')
    .replace(/<br\b[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const stripTags = (value = '') =>
  normalizeWhitespace(
    decodeHtml(String(value))
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )

const normalizeComparableUrl = (value) => {
  try {
    const url = new URL(String(value ?? ''))
    url.hash = ''
    return url.toString().replace(/\/$/, '')
  } catch {
    return String(value ?? '').replace(/\/$/, '')
  }
}

const buildJobId = (url) => {
  try {
    const pathnameParts = new URL(url).pathname.split('/').filter(Boolean)
    return pathnameParts.at(-1) || null
  } catch {
    return null
  }
}

const isIndiaLocation = (location) => /\bindia\b/i.test(normalizeWhitespace(location) || '')

const normalizeEmploymentType = (value) => {
  const normalized = normalizeWhitespace(value)?.toLowerCase()
  if (!normalized) return null
  if (normalized === 'full-time' || normalized === 'full time') return 'Full-time'
  return normalizeWhitespace(value)
}

const isBrainstormForceJobPage = (url) => {
  try {
    const parsed = new URL(String(url ?? ''))
    return parsed.origin === 'https://brainstormforce.com'
      && parsed.pathname.startsWith('/join/')
      && parsed.pathname !== '/join/'
      && !parsed.username && !parsed.password && !parsed.search && !parsed.hash
      && !String(url).includes('#') && !String(url).includes('?')
  } catch {
    return false
  }
}

const isTrustedApplyUrl = (url) => {
  try {
    const parsed = new URL(String(url ?? ''))
    return parsed.protocol === 'https:' && parsed.hostname === 'forms.brainstormforce.com'
  } catch {
    return false
  }
}

export const hasOfficialCareersPageSignal = (html = '') =>
  REQUIRED_SURFACE_PATTERNS.every((pattern) => pattern.test(String(html ?? '')))

export const extractCareersListings = (html = '') => {
  const source = String(html ?? '')
  if (Buffer.byteLength(source) > 4000000) throw new Error('Brainstorm Force careers page exceeds the parsing bound')
  const document = readVisibleNativeDocument(source, { strict: true })
  const root = document.nodes(node => node.tag === 'root')[0]
  const parents = new WeakMap(), summaries = new WeakMap(), active = new WeakSet(), ordered = []
  const pending = [{ node: root, depth: 0, hidden: false }]
  // Index each bounded subtree once. A missing field cannot scan into a later
  // card, and current nested Spectra blocks need no obsolete image attributes.
  while (pending.length) {
    const { node, depth, hidden } = pending.pop()
    if (depth > 128 || ordered.length >= 50000) throw new Error('Brainstorm Force careers tree exceeds the parsing bound')
    const classes = new Set((node.attrs.class || '').split(/\s+/))
    const excluded = hidden || node.inert || ['desktop', 'tablet', 'mobile'].every(size => classes.has('spectra-hide-' + size))
    ordered.push(node)
    if (!excluded) active.add(node)
    for (const child of node.children) {
      if (typeof child === 'string') continue
      parents.set(child, node)
      pending.push({ node: child, depth: depth + 1, hidden: excluded })
    }
  }
  const isTitle = node => node.tag === 'p' && /(?:^|;)\s*color\s*:\s*#000f32\s*(?:;|$)/i.test(node.attrs.style || '')
  const isApply = node => node.tag === 'a' && node.attrs['aria-label'] === 'Apply Now' && typeof node.attrs.href === 'string' && node.attrs.href.trim() !== ''
  for (const node of ordered.toReversed()) {
    const value = { paragraphs: [], anchors: [], titles: 0 }
    if (active.has(node)) {
      if (node.tag === 'p') value.paragraphs.push(node)
      if (isApply(node)) value.anchors.push(node)
      if (isTitle(node)) value.titles++
      for (const child of node.children) {
        if (typeof child === 'string') continue
        const nested = summaries.get(child)
        value.paragraphs = value.paragraphs.concat(nested.paragraphs).slice(0, 5)
        value.anchors = value.anchors.concat(nested.anchors).slice(0, 2)
        value.titles = Math.min(2, value.titles + nested.titles)
      }
    }
    summaries.set(node, value)
  }
  const listings = []
  const seen = new Map()
  const titles = ordered.filter(node => active.has(node) && isTitle(node)).reverse()
  if (titles.length > 200) throw new Error('Brainstorm Force role count exceeds the parsing bound')
  for (const titleNode of titles) {
    const parent = parents.get(titleNode)
    const siblings = parent.children.filter(child => typeof child !== 'string')
    const sequence = siblings.slice(siblings.indexOf(titleNode), siblings.indexOf(titleNode) + 5)
    let fields, anchor
    // The older public layout also allowed four consecutive paragraphs and a
    // link without a wrapper. Keep that finite, same-parent sequence intact.
    if (sequence.length === 5 && sequence.every(node => active.has(node))
      && sequence.slice(0, 4).every(node => node.tag === 'p') && isApply(sequence[4])
      && sequence.slice(1, 4).every(node => !isTitle(node))) {
      fields = sequence.slice(0, 4)
      anchor = sequence[4]
    } else {
      for (let node = parent; node; node = parents.get(node)) {
        const value = summaries.get(node)
        if (value.anchors.length === 0) continue
        const classes = (node.attrs.class || '').split(/\s+/)
        if ((classes.includes('role-card') || classes.includes('wp-block-spectra-container'))
          && value.paragraphs.length === 4 && value.paragraphs[0] === titleNode
          && value.titles === 1 && value.anchors.length === 1) {
          fields = value.paragraphs
          anchor = value.anchors[0]
        }
        break
      }
    }
    if (!fields || !anchor) continue
    const [title, description, location] = fields.slice(0, 3).map(node => normalizeWhitespace(document.text(node)))
    const employmentType = normalizeEmploymentType(document.text(fields[3]))
    let sourceUrl
    try { sourceUrl = new URL(anchor.attrs.href, CAREERS_URL).href } catch { continue }

    if (!title || !description || !location || !employmentType || !sourceUrl) continue
    if (employmentType !== 'Full-time') continue
    if (!isBrainstormForceJobPage(sourceUrl)) continue
    if (/^\d+\+?$/.test(title)) continue

    const key = normalizeComparableUrl(sourceUrl)
    const listing = {
      title,
      description,
      location,
      employmentType,
      sourceUrl,
      jobId: buildJobId(sourceUrl),
      isIndiaRole: isIndiaLocation(location),
    }
    if (seen.has(key)) {
      if (JSON.stringify(seen.get(key)) !== JSON.stringify(listing)) throw new Error('Brainstorm Force conflicting public role cards')
      continue
    }
    seen.set(key, listing)
    listings.push(listing)
  }

  return listings
}

export const extractDetailApplyUrl = (html = '') => normalizeWhitespace(
  String(html ?? '').match(APPLY_URL_PATTERN)?.[1] || null,
)

export const extractDetailHeading = (html = '') => stripTags(
  String(html ?? '').match(DETAIL_TITLE_PATTERN)?.[1] || null,
)

export const detailPageHasExpectedSignals = (html = '', listing = {}) => {
  const heading = extractDetailHeading(html)
  const applyUrl = extractDetailApplyUrl(html)
  const text = stripTags(html) || ''

  return heading === listing.title
    && isTrustedApplyUrl(applyUrl)
    && /\bJob Summary\b/i.test(text)
    && /\bApply Now\b/i.test(text)
    && (
      /\bAbout the Role\b/i.test(text)
      || /\bWhat you will be doing\b/i.test(text)
      || /\bWhat You Need to Know\b/i.test(text)
      || /\bRequired Skills and Qualifications\b/i.test(text)
    )
}

const defaultFetchPage = async (url, { signal } = {}) => {
  return fetchBrainstormPage(url, { signal, userAgent: USER_AGENT })



















}

const toJob = (listing, { applyUrl, scrapedAt }) => ({
  title: listing.title,
  company: COMPANY,
  department: null,
  location: listing.location,
  city: null,
  country: 'India',
  jobId: listing.jobId,
  requisitionId: listing.jobId,
  sourceUrl: listing.sourceUrl,
  applyUrl,
  employmentType: listing.employmentType,
  experienceRequired: null,
  minimumQualification: null,
  preferredQualification: null,
  requiredSkills: [],
  postingDate: null,
  closingDate: null,
  jobDescription: listing.description,
  remoteStatus: 'Remote',
  source: SOURCE,
  link: applyUrl,
  scrapedAt,
})

export const createBrainstormForceScraper = () => ({
  async run({ fetchPage = defaultFetchPage, now = () => new Date().toISOString(), signal } = {}) {
    const fetchCheckedPage = async url => {
      signal?.throwIfAborted()
      try {
        const page = await fetchPage(url, { signal })
        signal?.throwIfAborted()
        return page
      } catch (error) {
        signal?.throwIfAborted()
        throw error
      }
    }
    const careersPage = await fetchCheckedPage(CAREERS_URL)

    if (
      normalizeComparableUrl(careersPage?.url) !== normalizeComparableUrl(CAREERS_URL)
      || !hasOfficialCareersPageSignal(careersPage?.html)
    ) {
      throw new Error('Brainstorm Force verified official careers surface changed materially')
    }

    const listings = extractCareersListings(careersPage.html)
    if (listings.length === 0) {
      throw new Error('Brainstorm Force careers page no longer exposes the verified public role-card contract')
    }

    const indiaListings = listings.filter((listing) => listing.isIndiaRole)
    if (indiaListings.length === 0) {
      const jobs = [], verifiedAt = now()
      const evidence = { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: listings.length,
        observedVacancyCount: listings.length, sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null }
      attachSourceObservationEvidence(jobs, evidence)
      Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
        ...evidence, lifecycleCleanupAllowed: false, transportQualified: fetchPage === defaultFetchPage,
        observations: listings.map(listing => ({ ...listing, country: null, eligibilityQualified: false })),
        originalCareersHTML: careersPage.html, originalResponse: careersPage.originalResponse ?? null,
        reason: 'Visible public roles lack explicit India eligibility; Remote alone is not country eligibility',
      } })
      return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: CAREERS_URL,
        firstParty: fetchPage === defaultFetchPage, listingComplete: false, lifecycleCleanupAllowed: false,
        pagesFetched: 1, reportedTotal: null, indiaFacetCount: null, verifiedAt,
        reason: 'Visible public roles lack explicit India eligibility',
      })
    }

    const scrapedAt = now()
    const jobs = []

    for (const listing of indiaListings) {
      const detailPage = await fetchCheckedPage(listing.sourceUrl)

      if (
        normalizeComparableUrl(detailPage?.url) !== normalizeComparableUrl(listing.sourceUrl)
        || !detailPageHasExpectedSignals(detailPage?.html, listing)
      ) {
        continue
      }

      const applyUrl = extractDetailApplyUrl(detailPage.html)
      if (!isTrustedApplyUrl(applyUrl)) continue

      jobs.push(toJob(listing, { applyUrl, scrapedAt }))
    }

    if (jobs.length === 0) {
      throw new Error(
        'Brainstorm Force no longer exposes any trustworthy India-targeted public role pages with branded application forms',
      )
    }

    return jobs
  },
})

export const run = async (options = {}) => createBrainstormForceScraper().run(options)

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
