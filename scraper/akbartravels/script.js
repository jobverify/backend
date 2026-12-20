import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { AKBAR_TRAVELS_CATALOG } from './catalog.js'
import {createConfiguredPublicRead} from './currentPublicRead20261220.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = AKBAR_TRAVELS_CATALOG.source
export const COMPANY = AKBAR_TRAVELS_CATALOG.companyName
export const ROOT_URL = AKBAR_TRAVELS_CATALOG.rootUrl
export const HOME_URL = AKBAR_TRAVELS_CATALOG.homepageUrl
export const CAREERS_ROUTE_URL = AKBAR_TRAVELS_CATALOG.companyCareerPage
export const LOCALIZED_CAREERS_URL = AKBAR_TRAVELS_CATALOG.localizedCareersPage
export const VERIFIED_ON = AKBAR_TRAVELS_CATALOG.verifiedOn
export const VERIFIED_SURFACE_SUMMARY = AKBAR_TRAVELS_CATALOG.verifiedSurfaceSummary
export const ROOT_MISSING_JOB_ROUTE_URLS = [
  'https://www.akbartravels.com/career',
  'https://www.akbartravels.com/jobs',
  'https://www.akbartravels.com/join-us',
  'https://www.akbartravels.com/openings',
  'https://www.akbartravels.com/current-openings',
]
export const LOCALIZED_MISSING_JOB_ROUTE_URLS = [
  'https://www.akbartravels.com/in/career',
  'https://www.akbartravels.com/in/jobs',
  'https://www.akbartravels.com/in/join-us',
  'https://www.akbartravels.com/in/openings',
]

const PUBLIC_JOB_SIGNAL_PATTERNS = [
  /"@type"\s*:\s*"JobPosting"/i,
  /\bcurrent openings\b/i,
  /\bapply now\b/i,
  /\bview jobs\b/i,
  /\bjob vacancy\b/i,
  /boards\.greenhouse\.io/i,
  /job-boards\.greenhouse\.io/i,
  /jobs\.lever\.co/i,
  /ashbyhq\.com/i,
  /myworkdayjobs/i,
  /workdayjobs/i,
  /smartrecruiters/i,
  /jobvite/i,
  /successfactors/i,
  /oraclecloud/i,
  /darwinbox/i,
  /icims/i,
  /taleo/i,
  /peoplestrong/i,
]

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&#39;|&apos;|&rsquo;|&lsquo;|&#x27;/gi, "'")
  .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const getFinalUrl = (page, fallbackUrl) => page?.url || page?.finalUrl || fallbackUrl

export const hasOfficialHomepageSignal = (html) => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)

  return /<title>\s*Akbar Travels - Best Travel Website\. Book Flights, Hotels, Holidays & more\s*<\/title>/i.test(rawHtml)
    && ['Flights', 'Hotel', 'Visa', 'Holidays', 'Bus', 'Cruise', 'Forex', 'Careers']
      .every((term) => normalized.includes(term))
    && /Akbar Travels/i.test(normalized)
}

export const hasResumeOnlyCareersSignal = (html) => {
  const rawHtml = String(html ?? '')
  const normalized = normalizeWhitespace(rawHtml)

  return /<link[^>]+rel=["']canonical["'][^>]+href=["']https:\/\/www\.akbartravels\.com\/in\/careers["']/i.test(rawHtml)
    && /<h1[^>]*>\s*Careers\s*<\/h1>/i.test(rawHtml)
    && /Many Exciting job Opportunities/i.test(normalized)
    && /Careers@akbartravels/i.test(normalized)
    && /mailto:hr@akbartravels\.com/i.test(rawHtml)
    && /Please include the job designation in the subject line/i.test(normalized)
}

export const hasPublicJobListingSignal = (html) =>
  PUBLIC_JOB_SIGNAL_PATTERNS.some((pattern) => pattern.test(String(html ?? '')))

export const isKnownMissingJobRoute = (page = {}, requestedUrl) => {
  const finalUrl = getFinalUrl(page, requestedUrl)

  if (hasPublicJobListingSignal(page.html)) return false

  if (Number(page.status) === 200 && finalUrl === LOCALIZED_CAREERS_URL) {
    return [...ROOT_MISSING_JOB_ROUTE_URLS, ...LOCALIZED_MISSING_JOB_ROUTE_URLS].includes(requestedUrl)
      && hasResumeOnlyCareersSignal(page.html)
  }

  if (Number(page.status) === 404) {
    return finalUrl === requestedUrl
      && [...ROOT_MISSING_JOB_ROUTE_URLS, ...LOCALIZED_MISSING_JOB_ROUTE_URLS].includes(requestedUrl)
  }

  return false
}

export const createAkbarTravelsScraper = () => ({
  async run(options = {}) {
    const signal=options.signal;signal?.throwIfAborted()
    let reader
    try{
    const injected=options.fetchPage;signal?.throwIfAborted()
    const fetchImpl=options.fetchImpl;signal?.throwIfAborted()
    const requestIntervalMs=options.requestIntervalMs;signal?.throwIfAborted()
    if(injected!==undefined&&typeof injected!=='function'||injected&&fetchImpl)throw Error('Akbar Travels mixed or invalid public transport hooks')
    reader=injected?null:createConfiguredPublicRead({signal,fetchImpl,requestIntervalMs})
    const fetchPage=injected??reader.readPage
    const homepage = await fetchPage(ROOT_URL)
    signal?.throwIfAborted()
    if (getFinalUrl(homepage, ROOT_URL) !== HOME_URL) {
      throw new Error('Akbar Travels verified homepage redirect no longer matches the known public surface')
    }

    if (homepage.status !== 200 || !hasOfficialHomepageSignal(homepage.html)) {
      throw new Error('Akbar Travels verified India homepage no longer matches the known public surface')
    }

    const careersPage = await fetchPage(CAREERS_ROUTE_URL)
    signal?.throwIfAborted()
    if (getFinalUrl(careersPage, CAREERS_ROUTE_URL) !== LOCALIZED_CAREERS_URL) {
      throw new Error('Akbar Travels verified careers route no longer matches the known public surface')
    }

    if (hasPublicJobListingSignal(careersPage.html)) {
      throw new Error('Akbar Travels careers page now appears to expose a public jobs board')
    }

    if (careersPage.status !== 200 || !hasResumeOnlyCareersSignal(careersPage.html)) {
      throw new Error('Akbar Travels verified careers page no longer matches the known public surface')
    }

    signal?.throwIfAborted()
    const clock=options.now,verifiedAt=typeof clock==='function'?clock():new Date().toISOString()
    signal?.throwIfAborted()
    const jobs=[],audit={source:SOURCE,recordKind:'hiring-signals',observedRecordCount:1,observedVacancyCount:0,
      sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,
      sourceBrowserPublicationComplete:false,complete:false,transportQualified:!injected,
      rawPages:reader?.packets??[],logicalPages:[homepage,careersPage],
      observations:[{kind:'unqualified-resume-intake-copy',surface:LOCALIZED_CAREERS_URL,country:null,qualified:false,originalHTML:careersPage.html}]}
    attachSourceObservationEvidence(jobs,audit)
    Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
    attachInventoryEvidence(jobs,{status:'discovery-only',surface:LOCALIZED_CAREERS_URL,firstParty:true,listingComplete:false,
      lifecycleCleanupAllowed:false,pagesFetched:reader?.packets.length??2,reportedTotal:null,indiaFacetCount:null,verifiedAt,
      reason:'Resume-intake copy is not vacancy inventory; full programme/browser/company scope remains unqualified. Historical denied neighboring routes are not probed.'})
    signal?.throwIfAborted();return jobs
    }catch(error){signal?.throwIfAborted();if(reader&&error instanceof Error&&Object.isExtensible(error))error.nativeCollectionEvidence={source:SOURCE,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,complete:false,rawPages:[...reader.packets,...(error.nativeResponseReceipt?[error.nativeResponseReceipt]:[])]};throw error}
  },
})

export const run = async (options = {}) => createAkbarTravelsScraper().run(options)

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
