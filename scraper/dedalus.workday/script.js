import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runVerifiedWorkdayBoardUnion } from '../../scraper-support/shared/workdayBoardUnion.js'
import { createCurrentDeclaredNativeRead, nativeContract } from '../../scraper-support/utils/currentDeclaredNativeRead.js'
import { attachInventoryEvidence, readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { loadConfig } from '../../scraper-support/utils/loadConfig.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import DEDALUS_CATALOG from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = DEDALUS_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const JOB_OFFERS_URL = PROVIDER_METADATA.officialJobOffersPageUrl
export const WORKDAY_BOARD_URL = PROVIDER_METADATA.officialWorkdayBoardUrl
export const JOBS_API_URL = PROVIDER_METADATA.jobsApiUrl

const board = { tenant: 'dedalus', site: 'External', baseUrl: WORKDAY_BOARD_URL, scraperDir: currentDir }
const profile = {
  listingStrategy: 'jobs-api',
  jobsApiUrl: JOBS_API_URL,
  detailUrlBase: WORKDAY_BOARD_URL,
  officialCareersUrl: JOB_OFFERS_URL,
  inventoryScope: 'complete-board-country-proof',
  retainProvenIndiaOnUnresolvedLocations: true,
  locationCountry: null,
  searchText: '',
}
const employerPattern = /^(?:Dedalus(?: Group)?|DH Healthcare Software Services India (?:Private Limited|Pvt\.? Ltd\.?)(?: \(Dedalus\))?)$/i

function verifyPublisher(html) {
  const doc = readVisibleNativeDocument(html, { strict: true })
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const titles = doc.nodes(node => node.tag === 'title')
  const offers = doc.nodes(node => node.tag === 'a' && node.attrs.href && doc.text(node) === 'Our Job Offers'
    && URL.parse(node.attrs.href, CAREERS_URL)?.href === JOB_OFFERS_URL)
  nativeContract(canonical.length === 1 && canonical[0].attrs.href === CAREERS_URL
    && titles.length === 1 && titles[0].raw?.trim() === 'Careers - Dedalus Global'
    && !doc.nodes(node => node.tag === 'base').length && offers.length > 0,
  'Dedalus: the official careers page no longer declares its job-offers page')
}

export function createDedalusScraper(defaults = {}) {
  return {
    async run(overrides = {}) {
      const options = { ...defaults, ...overrides }
      const signal = AbortSignal.any([AbortSignal.timeout(600000), ...(options.signal ? [options.signal] : [])])
      signal.throwIfAborted()
      const config = loadConfig(currentDir)
      nativeContract(Object.entries(profile).every(([key, value]) => config[key] === value)
        && !config.officialVanityCareersUrl && !Object.hasOwn(config, 'officialVanityRedirectStatus'),
      'Dedalus: the current Workday board profile is missing or changed')
      nativeContract(!options.fetchPage && !options.fetchJson && !options.fetchImpl && !options.nativeFetchJson,
        'Dedalus: the complete-board check requires original HTTP responses')

      const reader = createCurrentDeclaredNativeRead(SOURCE, url => url === CAREERS_URL, { signal })
      verifyPublisher((await reader.read(CAREERS_URL)).originalText)
      const jobs = await runVerifiedWorkdayBoardUnion({
        source: SOURCE, company: COMPANY, boards: [board], employerPattern,
        completeSourceScope: false, allowUnresolvedCountryScope: true,
        scopeReason: 'Dedalus Workday observations require reconciled native listings and verified role worksites. Whole-company inventory remains unverified.',
      }, { ...options, signal, nativeDetailRecovery: false, retainNativeProof: true })
      return attachInventoryEvidence(jobs, { ...readInventoryEvidence(jobs), lifecycleCleanupAllowed: false })
    },
  }
}

export const run = options => createDedalusScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
