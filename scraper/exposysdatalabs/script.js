import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {inspectExposysNative,hasExposysPublisher} from './currentNative20261129.js'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const CAREERS_PAGE_URL = 'https://exposysdata.com/careers.html'
export const INTERNSHIP_PAGE_URL = 'https://exposysdata.com/internship.html'
export const REGISTRATION_URL = 'https://exposysdata.com/registration.php'
export const APPLICATION_EMAIL = 'hr@exposysdata.com'

const SOURCE = 'exposysdatalabs'
const COMPANY = 'Exposys Data Labs'

export const pageIndicatesExposysCareers=hasExposysPublisher
export const extractCareerJobs=html=>inspectExposysNative(html).observations.filter(r=>r.recordKind==='vacancy-row')
const ENTRY=CAREERS_PAGE_URL,HEADERS={'User-Agent':'Mozilla/5.0 (compatible; JobverifyCareerScraper/1.0)',Accept:'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'}
async function collect(options={}){
 options.signal?.throwIfAborted()
 const metadataFree=typeof options.fetchText==='function',cap=options.maxJobs??Infinity
 if(cap!==Infinity&&(!Number.isSafeInteger(cap)||cap<0))throw Error(SOURCE+' invalid caller cap')
 const io=metadataFree?null:createBoundedPublicCareerTransport({...options,source:SOURCE,allowedURL:(url,method)=>method==='GET'&&url===ENTRY})
 try{
  let html
  try{html=metadataFree?await options.fetchText(ENTRY):await io.fetchText(ENTRY,{headers:HEADERS})}finally{options.signal?.throwIfAborted()}
  const native=inspectExposysNative(html),vacancies=native.observations.filter(r=>r.recordKind==='vacancy-row')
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
export const createExposysDataLabsScraper=(defaults={})=>({run:options=>collect({...defaults,...options})})
export const run=options=>createExposysDataLabsScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  console.log(`Total Exposys Data Labs jobs scraped: ${jobs.length}`)
  if (isDryRun) saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
