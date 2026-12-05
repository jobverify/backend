import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {inspectElancerNative,hasElancerPublisher} from './currentNative20261129.js'
export const SOURCE = 'elanceritsolutions'
export const COMPANY = 'Elancer It Solutions'
export const HOMEPAGE_URL = 'https://elancerits.com/'
export const CAREERS_URL = 'https://elancerits.com/careers.html'
export const APPLICATION_EMAIL = 'hr@elancerits.com'

export const PROVIDER_METADATA = {
  source: SOURCE,
  companyName: COMPANY,
  officialBrandName: 'Elancer IT Solutions',
  adapter: 'script',
  modulePath: '../../scraper/elanceritsolutions/script.js',
  homepageUrl: HOMEPAGE_URL,
  companyCareerPage: CAREERS_URL,
  atsPlatform: 'official-first-party-openings-page',
  countryFilter: 'India',
  paginationStrategy: 'single-page-accordion-list',
  extractionStrategy: 'verified-first-party-careers-page+same-page-open-positions+email-apply',
  parser: 'custom-script',
  normalizationProfile: 'engineering-default',
  companyDomain: 'elancerits.com',
  verifiedOn: '2026-07-18',
  verifiedSurfaceSummary:
    'Verified on Saturday, July 18, 2026 that https://elancerits.com/careers.html was the live first-party Elancer IT Solutions careers page and that it exposed public same-page openings including Project Coordinator / Senior Team Coordinator and Business Development Executive - AI & Data Services, with resumes directed to hr@elancerits.com.',
  dryRunFile: 'elanceritsolutions/jobs.json',
}

export const hasOfficialCareersSignal=hasElancerPublisher
export const extractOpenings=html=>inspectElancerNative(html).observations
export const buildApplyUrl=()=> 'mailto:'+APPLICATION_EMAIL
const ENTRY=CAREERS_URL,HEADERS={'User-Agent':'node',Accept:'*/*'}
async function collect(options={}){
 options.signal?.throwIfAborted()
 const metadataFree=typeof options.fetchText==='function',cap=options.maxJobs??Infinity
 if(cap!==Infinity&&(!Number.isSafeInteger(cap)||cap<0))throw Error(SOURCE+' invalid caller cap')
 const io=metadataFree?null:createBoundedPublicCareerTransport({...options,source:SOURCE,allowedURL:(url,method)=>method==='GET'&&url===ENTRY})
 try{
  let html
  try{html=metadataFree?await options.fetchText(ENTRY):await io.fetchText(ENTRY,{headers:HEADERS})}finally{options.signal?.throwIfAborted()}
  const native=inspectElancerNative(html),vacancies=native.observations.filter(r=>r.recordKind==='vacancy-row')
  let stamp;try{stamp=typeof options.now==='function'?options.now():options.now??new Date().toISOString()}finally{options.signal?.throwIfAborted();io?.signal.throwIfAborted()}
  if(typeof stamp!=='string'||!Number.isFinite(Date.parse(stamp)))throw Error(SOURCE+' invalid observation clock')
  const jobs=vacancies.slice(0,cap).map(row=>({...row,source:SOURCE,link:row.applyUrl??null,scrapedAt:stamp})),kind=vacancies.length===native.observations.length?'vacancy-rows':'mixed',audit={source:SOURCE,company:COMPANY,recordKind:kind,observedRecordCount:native.observations.length,observedVacancyCount:vacancies.length,nativeRoleObservations:native.observations,sourceNativeUnscopedApplicationDeclarations:native.unscopedApplicationDeclarations,currentFilterProgramSHA256:native.currentFilterProgramSHA256??null,qualifiedIndiaJobs:0,companyIndiaTotal:null,companyGlobalTotal:null,sourceScopeComplete:false,lifecycleCleanupAllowed:false,currentNativePublicationVerified:!metadataFree,metadataFreeControl:metadataFree,externalProgrammesReviewed:false,websiteJavaScriptExecuted:false,applicationInteractions:0,callerCapped:cap<vacancies.length}
  attachSourceObservationEvidence(jobs,{source:SOURCE,recordKind:kind,observedRecordCount:native.observations.length,observedVacancyCount:vacancies.length,sourceScopeComplete:false})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:ENTRY,firstParty:!metadataFree,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:1,reportedTotal:null,indiaFacetCount:null,verifiedAt:stamp,reason:'native-current-observations-with-country-identity-criteria-and-company-scope-unresolved'})
  try{await options.onAudit?.(structuredClone(audit))}finally{options.signal?.throwIfAborted();io?.signal.throwIfAborted()}
  return jobs
 }finally{io?.close()}
}
export const run=options=>collect(options)
