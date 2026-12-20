import {createCurrentReader,need} from './currentRead20261220.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
const HOME='https://blusmart.com/'
export function holdLegacyPages(pages){
 const jobs=[],audit={source:'blusmart',legacyCallbackDiagnostic:true,originalDocuments:pages,sourceScopeComplete:false,lifecycleCleanupAllowed:false,companyGlobalTotal:null,companyIndiaTotal:null}
 attachSourceObservationEvidence(jobs,{source:'blusmart',recordKind:'mixed',observedRecordCount:0,observedVacancyCount:0,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 attachInventoryEvidence(jobs,{status:'coverage-gap',surface:HOME,firstParty:false,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:pages.length,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason:'Legacy placeholder callback diagnostics do not establish current employer identity, recruitment inventory or company zero.'})
 return jobs
}
export async function runCurrentEntry(options,entry){
 const io=createCurrentReader(options,[[HOME,'html']],{entry,maxReads:1})
 const audit={source:'blusmart',configuredEntry:HOME,originalHomepageHTML:null,
  companyIndiaTotal:null,companyGlobalTotal:null,qualifiedIndiaJobs:null,
  sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,
  companyInventoryQualified:false,browserActivationVerified:false,programmesExecuted:false,
  applicationEndpointFetched:false,applicationsSubmitted:false,
  qualificationHold:'Current configured entry redirects away from the historical tablet placeholder. The target, employer identity, programmes, recruitment channels, native criteria and workplace countries remain unqualified. No company zero or cleanup is authorized.'}
 try{
  const page=await io.read(HOME);audit.originalHomepageHTML=page.text
  // A future HTTP200 is evidence to review, never permission to revive guessed routes.
  need(false,'current configured publisher and recruitment inventory remain unqualified')
 }catch(error){
  options.signal?.throwIfAborted()
  if(error&&typeof error==='object'&&Object.isExtensible(error)){
   Object.assign(error,{softFailure:true,abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false})
   if(error.httpStatus>=300&&error.httpStatus<400)error.failureKind='surface_drift_or_fail_closed'
   Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,...io.stats()},configurable:true})
  }
  throw error
 }finally{io.close()}
}
