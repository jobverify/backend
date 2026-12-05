import { assertWorkdayPageAvailable } from '../../scraper-support/myworkday/pageAvailability.js'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { fetchJsonWithRetry, fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {CORPORATE_DETAILS_URL,NATIVE_API,readCurrentNativeShell,verifyCurrentNativeClients,
  verifyNativeLegalEmployer,verifyNativeConfiguration,nativeListingIdentity,verifyNativeListingPage,qualifyNativeRole} from './currentNative20261129.js'

import { LLOYDS_TECHNOLOGY_CENTRE_CATALOG as PROVIDER_METADATA } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export { PROVIDER_METADATA }
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const WORKDAY_BOARD_URL = PROVIDER_METADATA.officialWorkdayBoardUrl
export const JOBS_API_URL = PROVIDER_METADATA.jobsApiUrl

const PAGE_SIZE = 20

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/\u00a0/g, ' ')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const normalizeComparableUrl = (value) => {
  try {
    const url = new URL(value)
    return `${url.origin}${url.pathname}`.replace(/\/$/, '')
  } catch {
    return null
  }
}

export const hasOfficialCareersSignal = (html = '') => {
  const page = String(html ?? '')
  const text = normalizeWhitespace(page)

  return /<title>\s*Lloyds Technology Centre \| Careers\s*<\/title>/i.test(page)
    && text.includes('Careers at Lloyds Technology Centre')
    && text.includes("We're Lloyds Technology Centre*")
    && text.includes('Search and apply')
}

export const extractVerifiedWorkdayBoardUrl = (html = '') => {
  for (const match of String(html ?? '').matchAll(/href=["']([^"']+)["']/gi)) {
    const candidate = normalizeComparableUrl(match[1])
    if (
      candidate === normalizeComparableUrl(WORKDAY_BOARD_URL)
      || candidate === normalizeComparableUrl(`${WORKDAY_BOARD_URL}/`)
    ) {
      return WORKDAY_BOARD_URL
    }
  }

  return null
}

export const hasOfficialWorkdayBoardSignal = (html = '') => {
  const page = String(html ?? '')

  return /rel=["']canonical["'][^>]*href=["']https:\/\/lbg\.wd3\.myworkdayjobs\.com\/Lloyds_Technology_Centre["']/i.test(page)
    && /property=["']og:url["'][^>]*content=["']https:\/\/lbg\.wd3\.myworkdayjobs\.com\/Lloyds_Technology_Centre["']/i.test(page)
    && /tenant:\s*["']lbg["']/i.test(page)
    && /siteId:\s*["']Lloyds_Technology_Centre["']/i.test(page)
}

export const buildJobsApiRequest = (offset = 0, limit = PAGE_SIZE) => ({
  appliedFacets: {},
  limit,
  offset,
  searchText: '',
})

const extractCity = (location) => {
  const normalized = normalizeWhitespace(location)
  if (!normalized) return null

  return normalized.match(/^(Hyderabad|Bengaluru|Bangalore|Chennai|Gurugram|Gurgaon|Mumbai|Pune|Noida|New Delhi|Delhi)\b/i)?.[1] || null
}

const mapJobPosting = (posting, scrapedAt) => {
  const title = normalizeWhitespace(posting?.title)
  const rawLocation = normalizeWhitespace(posting?.locationsText)
  const jobId = nativeListingIdentity(posting).id
  const externalPath = String(posting?.externalPath ?? '').trim()
  const sourceUrl = externalPath
    ? `${WORKDAY_BOARD_URL}${externalPath.startsWith('/') ? externalPath : `/${externalPath}`}`
    : null

  if (!title || !rawLocation || !jobId || !sourceUrl) {
    throw new Error('Lloyds Technology Centre Workday jobs payload changed materially')
  }

  return {
    jobId,
    title,
    company: COMPANY,
    department: null,
    location: rawLocation,
    city: extractCity(rawLocation),
    country: null,
    sourceUrl,
    link: sourceUrl,
    source: SOURCE,
    postedAt: null,
    closingDate: null,
    jobDescription: null,
    minimumQualification: null,
    preferredQualification: null,
    requiredSkills: [],
    experienceRequired: null,
    requisitionId: jobId,
    scrapedAt,
  }
}

const defaultFetchText = (url,options={}) => fetchTextWithRetry(url, {
  ...options,
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    ...(options.headers||{}),
  },
  label: SOURCE,
  timeoutMs: 20000,
})

const defaultFetchJson = (url, options = {}) => fetchJsonWithRetry(url, {
  ...options,
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  },
  label: SOURCE,
  timeoutMs: 20000,
})

export const createLloydsTechnologyCentreScraper = ({
  now = () => new Date().toISOString(),
  pageSize = PAGE_SIZE,
} = {}) => ({
  async run({ fetchText = defaultFetchText, fetchJson = defaultFetchJson,signal,maxDetails=200 } = {}) {
    signal?.throwIfAborted()
    const careersHtml = await fetchText(CAREERS_URL,{signal})
    if (!hasOfficialCareersSignal(careersHtml)) {
      throw new Error('The verified Lloyds Technology Centre careers page no longer matches the trusted first-party surface')
    }

    const boardUrl = extractVerifiedWorkdayBoardUrl(careersHtml)
    if (boardUrl !== WORKDAY_BOARD_URL) {
      throw new Error('Lloyds Technology Centre verified Workday handoff changed materially')
    }

    const boardHtml = await fetchText(WORKDAY_BOARD_URL,{signal})
    assertWorkdayPageAvailable({ status: 200, html: boardHtml, url: WORKDAY_BOARD_URL }, { source: SOURCE, url: WORKDAY_BOARD_URL })
    if (!hasOfficialWorkdayBoardSignal(boardHtml)) {
      throw new Error('Lloyds Technology Centre verified Workday board changed materially')
    }

    if(pageSize!==PAGE_SIZE||!Number.isSafeInteger(maxDetails)||maxDetails<1||maxDetails>200)throw Error('Lloyds unreviewed native inventory read bound')
    const session=readCurrentNativeShell(boardHtml)
    let anonymousToken=session.token;session.token=null
    try{
      const legalHTML=await fetchText(CORPORATE_DETAILS_URL,{signal})
      const legalEmployer=verifyNativeLegalEmployer(careersHtml,legalHTML)
      const vendor=await fetchText(session.vendorURL,{signal,headers:{Accept:'application/javascript'}})
      const client=await fetchText(session.clientURL,{signal,headers:{Accept:'application/javascript'}})
      verifyCurrentNativeClients(vendor,client)
      const readJSON=(url,options={})=>fetchJson(url,{...options,redirect:'manual',credentials:'omit',attempts:1,signal,headers:{
        Accept:'application/json','Content-Type':'application/x-www-form-urlencoded','Accept-Language':session.locale,
        ...(options.headers||{}),'X-CALYPSO-CSRF-TOKEN':anonymousToken}})
      verifyNativeConfiguration(await readJSON(NATIVE_API+'/approot',{method:'GET'}))
      const records=[],seenIDs=new Set(),seenPaths=new Set(),nativePages=[]
      let offset=0,total=null
      do{
        signal?.throwIfAborted()
        const payload=await readJSON(JOBS_API_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(buildJobsApiRequest(offset,pageSize))})
        total=verifyNativeListingPage(payload,{offset,limit:pageSize,total,maxRoles:maxDetails})
        nativePages.push({offset,reportedTotal:payload.total,observedRows:payload.jobPostings.length})
        for(const posting of payload.jobPostings){
          const identity=nativeListingIdentity(posting)
          if(seenIDs.has(identity.id)||seenPaths.has(identity.path))throw Object.assign(Error('Lloyds duplicate native inventory identity'),{
            failureKind:'parser_or_contract_error',sourceScopeComplete:false,lifecycleCleanupAllowed:false})
          seenIDs.add(identity.id);seenPaths.add(identity.path);records.push(posting)
        }
        offset+=payload.jobPostings.length
      }while(offset<total)
      const jobs=[],nativeHeldRecords=[],nativeExclusions=[],nativePostingIDs=new Set(),scrapedAt=now()
      for(const posting of records){
        signal?.throwIfAborted()
        const identity=nativeListingIdentity(posting)
        try{
          const payload=await readJSON(identity.apiURL,{method:'GET'}),fact=qualifyNativeRole(posting,payload)
          if(nativePostingIDs.has(fact.info.id))throw Error('Duplicate native posting UUID')
          nativePostingIDs.add(fact.info.id)
          const base=mapJobPosting(posting,scrapedAt)
          jobs.push({...base,country:fact.country,location:fact.info.location+', '+fact.country,
            jobDescription:fact.description,sourceDescription:fact.description,postedAt:fact.posted.raw,postingDate:fact.posted.raw,
            closingDate:fact.closing.raw,sourceClosingDateIsExact:fact.closing.exact,nativeClosingDate:fact.closing,firstEverPublication:null,legalEmployer,
            sourceDetailComplete:true,sourceDescriptionIdentityComplete:true,sourceCountryScopeUnresolved:false,
            sourceEmployerIdentityComplete:true,sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
            applicationVisited:false,nativeApplicationURL:null,sourceNativeCountryEvidence:fact.countryEvidence,
            nativeHiringOrganization:fact.employer,nativeSourceRecord:{listing:posting,detail:payload}})
        }catch(error){
          signal?.throwIfAborted()
          if([401,402,403,406,407,429,451].includes(error.status??error.httpStatus))throw error
          const held={jobId:identity.id,url:identity.url,message:String(error.message||error).slice(0,400),failureKind:error.failureKind??'parser_or_contract_error'}
          if(/explicit native country is outside India/.test(held.message))nativeExclusions.push(held)
          else nativeHeldRecords.push(held)
        }
      }
      const qualification={source:SOURCE,observedNativeRecordCount:records.length,openingOrder:records.map(row=>nativeListingIdentity(row).id),
        nativePages,nativeHeldRecords,nativeExclusions,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false}
      if(!jobs.length)throw Object.assign(Error('Lloyds current native roles remain unqualified'),{
        failureKind:'coverage_gap',nativeEvidence:qualification,sourceScopeComplete:false,lifecycleCleanupAllowed:false})
      Object.defineProperty(jobs,'nativeQualificationEvidence',{value:qualification})
      attachSourceObservationEvidence(jobs,{source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:records.length,observedVacancyCount:records.length,
        sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
      return attachInventoryEvidence(jobs,{status:'coverage-gap',surface:WORKDAY_BOARD_URL,
        firstParty:fetchText===defaultFetchText&&fetchJson===defaultFetchJson,listingComplete:false,pagesFetched:nativePages.length+records.length+6,
        reportedTotal:null,indiaFacetCount:null,verifiedAt:scrapedAt,lifecycleCleanupAllowed:false,
        reason:'current-native-role-country-legal-employer-identity-full-criteria;company-scope-incomplete;held='+nativeHeldRecords.length+';excluded='+nativeExclusions.length})
    }finally{anonymousToken=null}
  },
})

export const run = async (options = {}) => createLloydsTechnologyCentreScraper().run(options)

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
