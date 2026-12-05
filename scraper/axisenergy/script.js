import path from 'path'
import { fileURLToPath } from 'url'
import { createHash } from 'node:crypto'

import { loadConfig } from '../../scraper-support/utils/loadConfig.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createBoundedPublicCareerTransport } from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const config = loadConfig(currentDir)

export const CAREER_PAGE_URL = 'https://axisenergy.in/career/'

const normalizeWhitespace = (value) => {
  if (value == null) return null

  const normalized = String(value)
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
    .replace(/&#39;|&apos;|&rsquo;|&#8217;/gi, "'")
    .replace(/&ndash;|&#8211;|&mdash;|&#8212;/gi, '-')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return normalized || null
}

const slugify = (value) => normalizeWhitespace(value)
  ?.toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '') || null

const normalizeTitle = (value) => normalizeWhitespace(value)
  ?.replace(/[\u2012-\u2015]/g, '-')
  ?.replace(/\s*-\s*/g, ' - ') || null

const extractLabeledValue = (lines, label) => {
  const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const values = [...new Set(lines.filter((line) => new RegExp(`^${escapedLabel}\\s*:`, 'i').test(line))
    .map((line) => normalizeWhitespace(line.replace(new RegExp(`^${escapedLabel}\\s*:\\s*`, 'i'), ''))).filter(Boolean))]
  if (values.length > 1) throw new Error('Axis Energy conflicting native ' + label + ' requires review')
  return values[0] || null
}

const nativeListingDocument = (html) => {
  const doc = readNativeDocument(html, { sourceRanges: true })
  return { doc, blocks: doc.nodes((node) => node.tag === 'div' && doc.hasClass(node, 'job-listing')) }
}
const inside = (node, parent) => node.sourceStart > parent.sourceStart && node.sourceEnd < parent.sourceEnd
const activeDetailLines = (node) => {
  const render = (value) => {
    if (typeof value === 'string') return value
    if (value.inert || ['script', 'style', 'a', 'button', 'form'].includes(value.tag)) return ''
    if (value.tag === 'br') return '\n'
    const text = value.children.map(render).join('')
    return ['p', 'li', 'div', 'h1', 'h2', 'h3', 'h4'].includes(value.tag) ? '\n' + text + '\n' : text
  }
  return render(node).split('\n').map(normalizeWhitespace).filter(Boolean)
}

export const pageIndicatesJobs = (html) => {
  const page = String(html ?? ''), { doc, blocks } = nativeListingDocument(page), head = activeHead(page)
  return head.titles.length === 1 && /^Career\s*-\s*Axis Energy$/i.test(head.titles[0])
    && doc.nodes((node) => /^h[1-6]$/.test(node.tag) && /Interested to join Axis/i.test(doc.text(node))).length > 0
    && doc.nodes((node) => /^h[1-6]$/.test(node.tag) && /Current Opening'?s/i.test(doc.text(node))).length > 0
    && blocks.length > 0
}

export const extractListings = (html) => {
  const page = String(html ?? ''), { doc, blocks } = nativeListingDocument(page), seen = new Set()
  return blocks.map((block) => {
    if (!Number.isInteger(block.sourceEnd) || blocks.some((other) => other !== block && inside(block, other))) {
      throw new Error('Axis Energy unbounded or nested native listing requires review')
    }
    const titles = doc.nodes((node) => inside(node, block) && node.tag === 'div' && doc.hasClass(node, 'job-title'))
    const details = doc.nodes((node) => inside(node, block) && node.tag === 'div' && doc.hasClass(node, 'job-details'))
    if (titles.length !== 1 || details.length > 1) throw new Error('Axis Energy ambiguous native listing fields require review')
    const nativeTitle = doc.text(titles[0]), title = normalizeTitle(nativeTitle), jobId = slugify(title)
    if (!title || !jobId || seen.has(jobId)) throw new Error('Axis Energy missing or duplicate listing observation identity requires review')
    seen.add(jobId)
    const detail = details[0], lines = detail ? activeDetailLines(detail) : []
    const location = extractLabeledValue(lines, 'Location'), qualification = extractLabeledValue(lines, 'Qualification'), experience = extractLabeledValue(lines, 'Experience')
    const applyTargets = doc.nodes((node) => inside(node, block) && node.tag === 'a' && /^Apply For Job$/i.test(doc.text(node)))
      .map((node) => node.attrs.href).filter((value) => typeof value === 'string')
    const department = title.includes('-') ? normalizeWhitespace(title.split('-').slice(1).join('-')) : title
    // These authored blocks do not establish country, a legal hiring employer,
    // stable native vacancy identity, rendered criteria or a per-role application.
    return {
      title,
      company: 'Axis Energy',
      department,
      location,
      city: null,
      country: null,
      jobId: `axisenergy-${jobId}`,
      requisitionId: null,
      sourceUrl: CAREER_PAGE_URL,
      applyUrl: null,
      employmentType: null,
      experienceRequired: experience,
      minimumQualification: qualification,
      preferredQualification: null,
      requiredSkills: [],
      postingDate: null,
      closingDate: null,
      jobDescription: null,
      sourceDescription: null,
      sourceDetailComplete: false,
      sourceDetailFailureKind: 'unqualified-native-listing-observation',
      sourceNativeTitle: nativeTitle,
      sourceNativeLocation: location,
      sourceNativeDetailsText: detail ? normalizeWhitespace(doc.text(detail)) : null,
      sourceNativeDetailsHtml: detail ? page.slice(detail.sourceOpenEnd, detail.sourceCloseStart) : null,
      sourceNativeBlockHtml: page.slice(block.sourceStart, block.sourceEnd),
      sourceNativeApplyTargets: applyTargets,
      sourceIdentityKind: 'title-derived-listing-observation',
      sourceStableVacancyIdentityUnresolved: true,
      sourceCountryScopeUnresolved: true,
      sourceCompanyScopeUnresolved: true,
      sourceCompanyLegalEntityUnresolved: true,
      sourceApplicationIdentityUnresolved: true,
      sourceCriterionVisibilityUnresolved: true,
      sourceScopeComplete: false,
      sourceListingComplete: false,
      lifecycleCleanupAllowed: false,
    }
  })
}

export const createAxisEnergyScraper = ({
  maxJobs = Number.isInteger(config.maxJobs) ? config.maxJobs : null,
} = {}) => ({
  async run(options = {}) {
    options.signal?.throwIfAborted()
    const legacy = typeof options.fetchText === 'function'
    const io = legacy ? null : createBoundedPublicCareerTransport({ ...options, source: 'axisenergy',
      allowedURL: (url, method) => url === CAREER_PAGE_URL && method === 'GET' })
    try {
      const html = legacy ? await options.fetchText(CAREER_PAGE_URL) : await io.fetchText(CAREER_PAGE_URL)
      options.signal?.throwIfAborted()
      if (!pageIndicatesJobs(html)) throw new Error('Axis Energy careers page no longer exposes the expected job listing blocks')
      const listings = extractListings(html), selectedListings = maxJobs ? listings.slice(0, maxJobs) : listings
      const jobs = selectedListings.map((job) => ({ ...job, source: 'axisenergy', link: null, scrapedAt: new Date().toISOString() }))
      const audit = { source: 'axisenergy', recordKind: 'vacancy-rows', observedRecordCount: listings.length,
        observedVacancyCount: listings.length, qualifiedIndiaJobs: 0, sourceScopeComplete: false,
        companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false,
        nativePageSHA256: createHash('sha256').update(html).digest('hex'), records: listings,
        metadataFreeControl: legacy, websiteJavaScriptExecuted: false, applicationInteractions: 0 }
      attachSourceObservationEvidence(jobs, audit)
      Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
      await options.onAudit?.(structuredClone(audit))
      io?.signal.throwIfAborted()
      return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: CAREER_PAGE_URL, firstParty: !legacy,
        listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 1, reportedTotal: null, indiaFacetCount: null,
        reason: 'native-listing-observations;country-legal-employer-vacancy-identity-application-and-rendered-criteria-unqualified' })
    } finally { io?.close() }
  },
})

export const run = async (options) => createAxisEnergyScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const isDryRun = process.argv.includes('--dry-run')
  console.log(`Running Axis Energy scraper standalone (${isDryRun ? 'dry-run' : 'live'})...`)
  const jobs = await run()
  console.log(`\nObserved Axis Energy vacancy rows: ${jobs.length}`)

  if (isDryRun) {
    const { saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
    console.log(`Dry run - wrote ${jobs.length} jobs to jobs.json`)
  } else if (readInventoryEvidence(jobs)?.listingComplete !== true) {
    console.error('Axis Energy vacancy observations remain unqualified; inventory and cleanup are incomplete')
    process.exitCode = 1
  } else {
    const { saveToDB } = await import('../../scraper-support/utils/saveToDB.js')
    const result = await saveToDB(jobs, 'axisenergy')
    console.log('DB result:', result)
    process.exit(0)
  }
}
