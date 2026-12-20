import {createCurrentReader,need} from './currentRead20261220.js'
const HOME='https://www.apeximports.com/'
export async function runCurrentEntry(options,entry){
 const io=createCurrentReader(options,[[HOME,'html']],{entry,maxReads:1})
 const audit={source:'apeximports',configuredEntry:HOME,originalHomepageHTML:null,
  companyIndiaTotal:null,companyGlobalTotal:null,qualifiedIndiaJobs:null,
  sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,
  companyInventoryQualified:false,browserActivationVerified:false,programmesExecuted:false,
  applicationEndpointFetched:false,applicationsSubmitted:false,
  qualificationHold:'Current configured entry redirects away from the historical moved-page snapshot. The target, employer identity, programmes, recruitment channels, native criteria and workplace countries remain unqualified. No company zero or cleanup is authorized.'}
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
