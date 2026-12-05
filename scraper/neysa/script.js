import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createBoundedPublicCareerTransport } from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { readNeysaListings, readNeysaDetail, isCurrentNeysaDetailURL } from './currentNative20261129.js'
import { NEYSA_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = NEYSA_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const OFFICIAL_BRAND_NAME = PROVIDER_METADATA.officialBrandName
export const CAREERS_PAGE_URL = PROVIDER_METADATA.companyCareerPage
export const JOB_OPENINGS_URL = PROVIDER_METADATA.officialJobOpeningsUrl
export const COMPANY_DOMAIN = PROVIDER_METADATA.companyDomain
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = PROVIDER_METADATA.verifiedSurfaceSummary

const safeDocument = html => {
  const doc = readNativeDocument(html)
  if (doc.nodes(node => node.tag === 'base' || node.tag === 'meta' && /refresh/i.test(node.attrs['http-equiv'] || '')).length) return null
  return doc
}

export const extractOfficialJobOpeningsUrl = (html) => {
  try {
    const doc = safeDocument(html)
    if (!doc) return null
    const anchors = doc.nodes(node => node.tag === 'a' && doc.text(node) === 'View Job Openings')
    if (!anchors.length || anchors.some(node => Object.keys(node.attrs).some(name => /^on/i.test(name)))) return null
    const targets = anchors.map(node => new URL(node.attrs.href, CAREERS_PAGE_URL).href)
    return targets.every(url => url === JOB_OPENINGS_URL) ? JOB_OPENINGS_URL : null
  } catch { return null }
}

export const hasOfficialCareersPageSignal = (html) => {
  try {
    const doc = safeDocument(html), titles = activeHead(html).titles
    return Boolean(doc) && titles.length === 1
      && /^(?:Careers at Neysa \| Build the Future of AI Infrastructure|Career\s*[\u2013-]\s*Neysa)$/i.test(titles[0])
      && doc.nodes(node => /^h[1-6]$/.test(node.tag) && /Build the Future of AI Infrastructure|\bCareer\b/i.test(doc.text(node))).length > 0
      && extractOfficialJobOpeningsUrl(html) === JOB_OPENINGS_URL
  } catch { return false }
}

export const hasOfficialJobOpeningsSignal = (html) => {
  try {
    const doc = safeDocument(html), titles = activeHead(html).titles
    return Boolean(doc) && titles.length === 1
      && /^(?:Job Opening - Build a Career at Neysa|Job Openings?\s*[\u2013-]\s*Neysa)$/i.test(titles[0])
      && doc.nodes(node => doc.hasClass(node, 'job-section')).length > 0
      && doc.nodes(node => node.tag === 'h3' && doc.hasClass(node, 'job-title')).length > 0
  } catch { return false }
}

export const extractJobListings = readNeysaListings
export const extractJobDetail = readNeysaDetail

export const createNeysaScraper = ({ maxJobs = null } = {}) => ({
  async run(options = {}) {
    options.signal?.throwIfAborted()
    if (maxJobs !== null && (!Number.isSafeInteger(maxJobs) || maxJobs < 0)) throw Error('Invalid Neysa result limit')
    const metadataFree = typeof options.fetchText === 'function', allowed = new Set([CAREERS_PAGE_URL, JOB_OPENINGS_URL])
    const io = metadataFree ? null : createBoundedPublicCareerTransport({ ...options, source: SOURCE,
      allowedURL: (url, method) => method === 'GET' && allowed.has(url) })
    const read = url => metadataFree ? options.fetchText(url) : io.fetchText(url)
    try {
      const careersHtml = await read(CAREERS_PAGE_URL)
      options.signal?.throwIfAborted()
      if (!hasOfficialCareersPageSignal(careersHtml)) throw Error('The verified Neysa official careers page changed materially')
      if (extractOfficialJobOpeningsUrl(careersHtml) !== JOB_OPENINGS_URL) throw Error('The verified Neysa careers page no longer links to the expected job openings page')
      const boardHtml = await read(JOB_OPENINGS_URL)
      options.signal?.throwIfAborted()
      if (!hasOfficialJobOpeningsSignal(boardHtml)) throw Error('The verified Neysa job openings page changed materially')
      const listings = extractJobListings(boardHtml)
      if (!listings.length) throw Error('The verified Neysa job openings page no longer exposes parseable public jobs')
      if (!metadataFree && listings.some(listing => !isCurrentNeysaDetailURL(listing.detailUrl))) throw Error('Neysa declared native detail URL changed')
      for (const listing of listings) allowed.add(listing.detailUrl)
      const selected = maxJobs === null ? listings : listings.slice(0, maxJobs), jobs = []
      const scrapedAt = options.now ? options.now() : new Date().toISOString()
      for (const listing of selected) {
        options.signal?.throwIfAborted()
        const html = await read(listing.detailUrl)
        options.signal?.throwIfAborted()
        const detail = extractJobDetail(html, listing)
        if (!detail.jobDescription) throw Error('Neysa job detail page drifted from the verified surface: ' + listing.detailUrl)
        jobs.push({ ...detail, source: SOURCE, link: detail.applyUrl ? listing.detailUrl : null, scrapedAt })
      }
      const audit = { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: listings.length,
        observedVacancyCount: listings.length, returnedNativeObservations: jobs.length, qualifiedIndiaJobs: 0,
        explicitNonconflictingIndiaCountryFacts: jobs.filter(job => job.country === 'India').map(job => job.jobId),
        unknownCountryObservations: jobs.filter(job => job.country === null).map(job => job.jobId),
        sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false,
        sourceNativeRaw: jobs, nativeListings: listings, metadataFreeControl: metadataFree,
        websiteJavaScriptExecuted: false, applicationReads: 0 }
      attachSourceObservationEvidence(jobs, audit)
      Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
      try {
        await options.onAudit?.(structuredClone(audit))
      } finally {
        options.signal?.throwIfAborted()
        io?.signal.throwIfAborted()
      }
      return attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: JOB_OPENINGS_URL, firstParty: !metadataFree,
        listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 1, reportedTotal: null, indiaFacetCount: null,
        reason: 'native-vacancy-observations;country-conflicts-unresolved-country-legal-employer-identity-and-rendered-criteria-unqualified' })
    } finally { io?.close() }
  },
})

export const run = async (options = {}) => createNeysaScraper(options).run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const isDryRun = process.argv.includes('--dry-run'), jobs = await run()
  if (isDryRun) {
    const { saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else if (readInventoryEvidence(jobs)?.listingComplete !== true) {
    console.error('Neysa native observations do not establish qualified company vacancy inventory')
    process.exitCode = 1
  } else {
    const { saveToDB } = await import('../../scraper-support/utils/saveToDB.js')
    await saveToDB(jobs, SOURCE)
  }
}
