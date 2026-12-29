import {createCurrentReader,need} from './currentRead20261220.js'
import {CONFIGURED_REDIRECT_TARGET} from './catalog.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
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
  const stats=io.stats(), receipt=stats.receipts[0]
  if(error?.httpStatus===301&&!error.accessChallenge&&stats.requests===1
   &&receipt?.status===301&&receipt.requestedURL===HOME&&receipt.finalURL===HOME
   &&receipt.headers?.location===CONFIGURED_REDIRECT_TARGET){
   const jobs=[],verifiedAt=new Date(options.now?.()??Date.now()).toISOString()
   Object.defineProperty(jobs,'nativeCollectionEvidence',{
    value:{...audit,...stats,verifiedAt,configuredRedirectTarget:CONFIGURED_REDIRECT_TARGET},configurable:true,
   })
   return attachInventoryEvidence(jobs,{
    status:'coverage-gap',surface:HOME,firstParty:false,listingComplete:false,
    lifecycleCleanupAllowed:false,pagesFetched:1,reportedTotal:null,indiaFacetCount:null,
    verifiedAt,reason:'apex-imports-registered-redirect-employer-unqualified',
   })
  }
  if(error&&typeof error==='object'&&Object.isExtensible(error)){
   Object.assign(error,{softFailure:true,abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false})
   if(error.httpStatus>=300&&error.httpStatus<400)error.failureKind='surface_drift_or_fail_closed'
   Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,...stats},configurable:true})
  }
  throw error
 }finally{io.close()}
}
