import profile from './reviewedPublication20261220.json' with {type:'json'}
import {beginCurrentDeadline,captureEntryOptions,createCurrentReader,need} from './currentRead20261220.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

export async function runCurrentDeclaredPublication(options,entry=beginCurrentDeadline()){
 const captured=captureEntryOptions(options,entry),io=createCurrentReader(captured,[[profile.configuredURL,'html'],[profile.declaredURL,'html']],{entry,maxReads:4,redirects:{[profile.configuredURL]:{status:profile.redirectStatus,target:profile.literalLocation}}})
 const audit={source:profile.source,rawNativeDocuments:[],routeDeclarations:[],rawVacancyRecords:null,qualifiedIndiaJobs:null,sourceScopeComplete:false,sourceListingComplete:false,companyInventoryQualified:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,browserActivationVerified:false,applicationOwnershipQualified:false,programmesExecuted:false,formsSubmitted:false,closingIdentityMatched:false,qualificationHold:'Exact configured careers redirect and contact-page originals only. The Careers tab, external browser programmes/styles, form activation, vacancy criteria/country and company inventory remain unqualified. No company zero, India zero or cleanup authority.'}
 let ready=false
 try{
  for(const phase of['opening','closing']){
   const route=await io.read(profile.configuredURL)
   audit.routeDeclarations.push({phase,configuredURL:profile.configuredURL,status:route.status,literalLocation:route.location,declaredURL:profile.declaredURL,bodyNotRead:true})
   need(route.status===profile.redirectStatus&&route.location===profile.literalLocation,'current configured careers declaration changed')
   const page=await io.read(profile.declaredURL),document={phase,url:profile.declaredURL,originalHTML:page.text,bodySHA256:page.sha256,qualified:false}
   audit.rawNativeDocuments.push(document)
   need(page.sha256===profile.documentSHA256&&Buffer.byteLength(page.text)===profile.documentBytes,'current publication complete reviewed context changed')
   document.qualified=true
  }
  audit.closingIdentityMatched=true;Object.assign(audit,io.stats())
  const jobs=[]
  attachSourceObservationEvidence(jobs,{source:profile.source,recordKind:'mixed',observedRecordCount:0,observedVacancyCount:0,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:profile.configuredURL,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason:audit.qualificationHold})
  io.check();ready=true;return jobs
 }catch(error){
  captured.signal?.throwIfAborted()
  if(error&&typeof error==='object'&&Object.isExtensible(error)){
   Object.assign(error,{softFailure:true,abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false})
   Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,...io.stats()},configurable:true})
  }
  throw error
 }finally{io.close({checkCompletion:ready})}
}
