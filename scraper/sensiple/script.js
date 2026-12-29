import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { getValidIndiaCityForJob } from '../../src/utils/publicJobLocationScope.js'
import { extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createBoundedPublicCareerTransport } from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import { nativeContract } from '../../scraper-support/utils/currentDeclaredNativeRead.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import SENSIPLE_CATALOG from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = SENSIPLE_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const JOBS_API_URL = PROVIDER_METADATA.jobsApiUrl
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn

const CAREERS_TITLE = 'Careers at Sensiple | Join Our Team of Innovators'
const LISTING_DECLARATION = /\/\* Load Jobs \*\/\s*fetch\(\s*(["'])(https:\/\/www\.sensiple\.com\/wp-admin\/admin-ajax\.php\?action=[a-z0-9_]+)\1\s*\)\s*\.then\(\s*res\s*=>\s*res\.json\(\)\s*\)/g
const ROLE_ANCHOR = /id="desc-\$\{escapeHtml\(job\.ReqIntID\b/
const ROLE_ID = /^[a-z0-9_-]{1,96}$/i
const CHENNAI_LOCATION = /^Chennai(?:,\s*Tamil Nadu)?(?:,\s*India)?$/i
const DESCRIPTION_LOCATION = /^Location:\s*(Chennai(?:,\s*Tamil Nadu)?(?:,\s*India)?)(?=\s+(?:Job Description|Work Mode|Role and Responsibilities|Experience|Shift)\b|$)/i

const normalizeWhitespace = value => String(value ?? '').replace(/\s+/g, ' ').trim() || null

const inspectCareersPage = html => {
  const document = readNativeDocument(html)
  const heads = document.nodes(node => node.tag === 'head')
  const [head] = heads
  const titles = head ? document.nodes(node => node.tag === 'title', head) : []
  const canonicals = head ? document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical', head) : []
  const openingHeadings = document.nodes(node => node.tag === 'h2' && document.text(node) === 'Current Openings')
  const listings = document.nodes(node => node.attrs.id === 'jobListings' && document.text(node) === 'Loading jobs...')
  const scripts = document.nodes(node => node.tag === 'script' && !node.attrs.src
    && /^(?:|module|text\/javascript|application\/javascript)$/i.test(node.attrs.type || '')
    && ROLE_ANCHOR.test(node.raw ?? '') && /\brenderJobs\(allJobs\)/.test(node.raw ?? ''))
  const listDeclarations = scripts.flatMap(node => [...node.raw.matchAll(LISTING_DECLARATION)].map(match => match[2]))

  return {
    official: heads.length === 1 && titles.length === 1 && normalizeWhitespace(titles[0].raw) === CAREERS_TITLE
      && canonicals.length === 1 && canonicals[0].attrs.href === CAREERS_URL && openingHeadings.length === 1
      && listings.length === 1 && !document.nodes(node => node.tag === 'base').length,
    jobsApiUrl: listDeclarations.length === 1 ? listDeclarations[0] : null,
  }
}

export const hasOfficialCareersSignal = (html = '') => inspectCareersPage(html).official
export const extractJobsApiUrl = (html = '') => inspectCareersPage(html).jobsApiUrl

const readIndiaLocation = (job, title, description) => {
  const declaredCountry = normalizeWhitespace(job.Country)
  if (declaredCountry && !/^(?:India|IN)$/i.test(declaredCountry)) return null
  const roleHeading = 'Job Title: ' + title + ' '
  const criteria = description.toLowerCase().startsWith(roleHeading.toLowerCase())
    ? description.slice(roleHeading.length) : description
  const nativeLocation = normalizeWhitespace(job.Location) ?? criteria.match(DESCRIPTION_LOCATION)?.[1]
  if (!nativeLocation) return null
  if (CHENNAI_LOCATION.test(nativeLocation)) {
    return { city: 'Chennai', location: /\bIndia$/i.test(nativeLocation) ? nativeLocation : nativeLocation + ', India' }
  }
  if (!/,\s*India$/i.test(nativeLocation)) return null
  const city = getValidIndiaCityForJob({ country: 'India', location: nativeLocation })
  return city && city !== 'Remote' ? { city, location: nativeLocation } : null
}

const isPublished = job => {
  const status = normalizeWhitespace(job.Status)
  return !status || /^active$/i.test(status)
}

export const normalizeJobPayload = (job = {}, { scrapedAt } = {}) => {
  if (!job || typeof job !== 'object' || Array.isArray(job)) return null
  const jobId = normalizeWhitespace(job.ReqIntID)
  const title = normalizeWhitespace(job.JobTitle)
  const description = extractActiveDescription(job.Description)
  if (!jobId || !ROLE_ID.test(jobId) || !title || !description || !isPublished(job)) return null

  const location = readIndiaLocation(job, title, description)
  if (!location) return null

  const sourceUrl = CAREERS_URL + '#desc-' + jobId
  return {
    jobId,
    title,
    company: COMPANY,
    department: null,
    ...location,
    country: 'India',
    sourceUrl,
    applyUrl: CAREERS_URL,
    applicationUrlIsGeneric: true,
    employmentType: null,
    experienceRequired: normalizeWhitespace(job.TotalExp),
    minimumQualification: null,
    preferredQualification: null,
    requiredSkills: normalizeWhitespace(job.PrimarySkills)?.split(',').map(normalizeWhitespace).filter(Boolean) || [],
    postingDate: null,
    closingDate: null,
    jobDescription: description,
    requisitionId: normalizeWhitespace(job.ReqID) ?? jobId,
    source: SOURCE,
    link: sourceUrl,
    scrapedAt,
  }
}

export const createSensipleScraper = ({ now: defaultNow = () => new Date().toISOString() } = {}) => ({
  async run({ fetchText, fetchJson, fetchImpl, signal, now = defaultNow } = {}) {
    signal?.throwIfAborted()
    const io = createBoundedPublicCareerTransport({
      source: SOURCE, fetchText, fetchJson, fetchImpl, signal,
      allowedURL: (url, method) => method === 'GET' && (url === CAREERS_URL || url === JOBS_API_URL),
    })
    try {
      const html = await io.fetchText(CAREERS_URL)
      if (/<title[^>]*>\s*(?:Just a moment|Attention Required|Access Denied|Robot Check|Verify you are human)/i.test(html)
        || /\/cdn-cgi\/challenge-platform|id=["']challenge-form["']/i.test(html)) {
        throw Object.assign(new Error('Sensiple public careers page returned an access challenge'), {
          softFailure: true, upstreamOutage: true, abortRetries: true, accessChallenge: true,
          failureKind: 'blocked_or_access_denied', sourceScopeComplete: false, lifecycleCleanupAllowed: false,
        })
      }
      const page = inspectCareersPage(html)
      nativeContract(page.official, 'The verified Sensiple careers page no longer matches the trusted first-party surface')
      nativeContract(page.jobsApiUrl === JOBS_API_URL, 'The verified Sensiple careers page no longer exposes the trusted jobs payload URL')

      const payload = await io.fetchJson(JOBS_API_URL)
      nativeContract(payload?.success === true && Array.isArray(payload.data)
        && payload.data.every(row => row && typeof row === 'object' && !Array.isArray(row)),
      'The verified Sensiple jobs payload no longer matches the trusted first-party contract')

      const listing = payload.data.filter(isPublished)
      const ids = listing.map(job => normalizeWhitespace(job.ReqIntID))
      nativeContract(ids.every(id => id && ROLE_ID.test(id)) && new Set(ids).size === ids.length,
        'The verified Sensiple jobs payload returned invalid or duplicate requisition identities')

      const scrapedAt = now()
      const jobs = listing.map(job => normalizeJobPayload(job, { scrapedAt })).filter(Boolean).map(job => ({
        ...job,
        companyCareerPage: CAREERS_URL,
        companyDomain: PROVIDER_METADATA.companyDomain,
        atsPlatform: PROVIDER_METADATA.atsPlatform,
      }))
      attachSourceObservationEvidence(jobs, {
        source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: listing.length,
        observedVacancyCount: listing.length, sourceScopeComplete: false,
      })
      return attachInventoryEvidence(jobs, {
        status: 'coverage-gap', surface: CAREERS_URL, firstParty: true, listingComplete: false,
        lifecycleCleanupAllowed: false, pagesFetched: 2, verifiedAt: scrapedAt,
        reason: 'configured-sensiple-published-vacancies-company-inventory-unproven',
      })
    } finally {
      io.close()
    }
  },
})

export const run = async (options = {}) => createSensipleScraper().run(options)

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
