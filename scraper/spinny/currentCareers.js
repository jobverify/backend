import { createHash } from 'node:crypto'

import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { normalizeCity } from '../../scraper-support/utils/cityNormalizer.js'
import { fetchJsonWithRetry } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { SPINNY_CATALOG } from './catalog.js'

const { source, companyName, companyCareerPage, officialCareersHandoffUrl } = SPINNY_CATALOG
const assetBase = 'https://spn-sta.spinny.com/spinny-web/2.0.421/assets/js/'
const releases = [
  ['92017.55a6f3e566aa9165987e.desktop.js', '83de5911094ae95586c9dfe2ddc93730aad2d9ee9d555950e993059a25035346'],
  ['main.e5c319ed9a89e877f4b8.desktop.js', '05059b2fb1356e73d4f2bb744e8f1d2d8a0dace5c78f287e4708083c410f7601'],
]
export const CURRENT_JOBS_URL = new URL('/api/careers/jobs/', companyCareerPage).href
export const CURRENT_APPLY_BOARD = officialCareersHandoffUrl

// The employer's Current Openings section links these location labels to its India recruiting scope.
const indiaLocations = new Set([
  'Ahmedabad', 'Allahabad', 'Bengaluru', 'Chennai', 'Coimbatore', 'Delhi', 'Faridabad', 'Gurugram',
  'Hyderabad', 'Indore', 'Jaipur', 'Jodhpur', 'Kanpur', 'Kochi', 'Kolkata', 'Lucknow', 'Mumbai', 'Pune',
  'Tiruchirappalli', 'Vishakhapatnam', 'Vizag', 'Zirakpur',
])

const coverageError = message => Object.assign(Error(message), {
  failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
})

export const hasCurrentSpinnyCareersSignals = html => {
  const { titles } = activeHead(html)
  if (titles.length !== 1 || titles[0] !== 'Spinny Careers | Spinny.com') return false
  const doc = readNativeDocument(html)
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return canonical.length === 1 && canonical[0].attrs.href === companyCareerPage
    && doc.nodes(node => node.tag === 'h2' && doc.text(node) === 'Current Openings').length === 1
    && releases.every(([asset]) => doc.nodes(node => node.tag === 'script' && node.attrs.src === assetBase + asset).length === 1)
}

const assertPublisherRelease = async readText => {
  for (const [asset, expectedSha] of releases) {
    const program = await readText(assetBase + asset)
    if (createHash('sha256').update(program).digest('hex') !== expectedSha) {
      throw coverageError('Spinny current careers request declaration changed')
    }
  }
}

const roleFields = row => ({
  id: row?.id,
  title: row?.title,
  department: row?.department,
  locations: row?.locations,
  employeeType: row?.employeeType,
  experience: row?.experience,
  isRemote: row?.isRemote,
  summary: row?.summary,
})

const readListing = async readJson => {
  const { jobs } = await readJson(CURRENT_JOBS_URL) ?? {}
  if (!Array.isArray(jobs) || jobs.length > 150 || jobs.some(row => typeof row?.id !== 'string'
    || !/^[a-f0-9]{14}$/.test(row.id) || typeof row.title !== 'string' || !row.title.trim())
    || new Set(jobs.map(row => row.id)).size !== jobs.length) {
    throw coverageError('Spinny current careers inventory changed its public job contract')
  }
  return jobs.map(roleFields).sort((left, right) => left.id.localeCompare(right.id))
}

const publicJob = ({ listing, detail, sourceUrl, scrapedAt }) => {
  if (JSON.stringify(roleFields(detail)) !== JSON.stringify(listing)
    || typeof detail?.description !== 'string' || detail.description.replace(/<[^>]*>/g, ' ').trim().length < 100
    || !Array.isArray(detail.locations) || !detail.locations.length
    || detail.locations.some(location => !indiaLocations.has(location))) return null

  const applyUrl = CURRENT_APPLY_BOARD + '/jobDetails/' + encodeURIComponent(detail.id)
  return {
    source, company: companyName, title: detail.title, department: detail.department || null,
    jobId: detail.id, requisitionId: detail.id, country: 'India',
    city: detail.locations.length === 1 ? normalizeCity(detail.locations[0]) : null,
    location: detail.locations.join(' / ') + ', India',
    employmentType: detail.employeeType || null, experienceRequired: detail.experience || null,
    workModel: detail.isRemote === true ? 'Remote' : null,
    jobDescription: detail.description, jobSummary: detail.summary || null,
    postingDate: null, closingDate: null, sourceUrl, applyUrl, link: applyUrl,
    sourceDetailComplete: true, sourceListingComplete: false, scrapedAt,
  }
}

export const runCurrentSpinny = async ({ readText, readJson, maxJobs, now }) => {
  await assertPublisherRelease(readText)
  const opening = await readListing(readJson)
  const scrapedAt = now()
  const jobs = []
  for (const listing of opening) {
    const sourceUrl = CURRENT_JOBS_URL + listing.id + '/'
    let detail
    try {
      detail = (await readJson(sourceUrl))?.job
    } catch (error) {
      if ([404, 410].includes(error?.status)) continue
      throw error
    }
    const job = publicJob({ listing, detail, sourceUrl, scrapedAt })
    if (job) jobs.push(job)
    if (maxJobs && jobs.length >= maxJobs) break
  }
  const closing = await readListing(readJson)
  if (JSON.stringify(closing) !== JSON.stringify(opening)) {
    throw coverageError('Spinny current careers listing changed during role verification')
  }

  attachSourceObservationEvidence(jobs, { source, recordKind: 'vacancy-rows', observedRecordCount: opening.length,
    observedVacancyCount: opening.length, sourceScopeComplete: false })
  return attachInventoryEvidence(jobs, { status: 'discovery-only', surface: companyCareerPage, firstParty: true,
    listingComplete: false, lifecycleCleanupAllowed: false, pagesFetched: 1, reportedTotal: opening.length,
    indiaFacetCount: null, verifiedAt: scrapedAt, reason: 'spinny-current-employer-declared-jobs-and-details' })
}

export const fetchSpinnyJobs = (url, { fetchImpl, signal } = {}) => fetchJsonWithRetry(url, {
  fetchImpl, signal, credentials: 'omit', redirect: 'manual', attempts: 1, timeoutMs: 15000,
  headers: { Accept: 'application/json' }, label: 'Spinny public role data',
})
