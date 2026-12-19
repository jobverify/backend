import {isDeepStrictEqual as equal} from 'node:util'
import {createHash} from 'node:crypto'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {projectedDate,need} from './currentFacts20261120.js'
import {HOME,BOARD,currentHomepage,collectionListing,collectionRole,reconcileFinalCard} from './collectionFacts20261206.js'

const stable=rows=>[...rows].sort((a,b)=>a.url.localeCompare(b.url))
const listingFacts=listing=>stable(listing.records.map(({fields:_fields,...r})=>r))
export async function runCurrentCollection(options={}){
 options.signal?.throwIfAborted()
 const at=typeof options.now==='function'?options.now():options.now??new Date().toISOString()
 need(Number.isFinite(Date.parse(at)),'invalid collection clock')
 if(options.maxJobs!==undefined)need(Number.isSafeInteger(options.maxJobs)&&options.maxJobs>=0,'invalid caller job limit')
 const allowed=new Set([HOME,BOARD]),receipts=[]
 const io=createBoundedPublicCareerTransport({...options,source:'island',allowedURL:(url,method)=>method==='GET'&&allowed.has(url)})
 const read=async url=>{
  need(receipts.length<260,'native collection request limit')
  const body=await io.fetchText(url)
  receipts.push({url,method:'GET',bytes:Buffer.byteLength(body),sha256:createHash('sha256').update(body).digest('hex')})
  need(receipts.reduce((sum,r)=>sum+r.bytes,0)<=48*1024*1024,'native collection byte limit')
  return body
 }
 const listing=async()=>{
  currentHomepage(await read(HOME));const model=collectionListing(await read(BOARD))
  for(const row of model.records)allowed.add(row.url)
  return model
 }
 const details=async(model,phase)=>{
  const roles=[],held=[]
  for(const row of model.published){
   try{roles.push(collectionRole(await read(row.url),row,at))}
   catch(error){
    io.signal.throwIfAborted()
    if(error.failureKind!=='parser_or_contract_error'&&![404,410].includes(error.status))throw error
    held.push({url:row.url,phase,reason:error.message,status:error.status??null,...(error.nativeCriteriaEvidence?{nativeCriteriaEvidence:error.nativeCriteriaEvidence}:{})})
   }
  }
  return{roles,held}
 }
 try{
  const openingListing=await listing(),opening=await details(openingListing,'opening')
  const closingListing=await listing(),closing=await details(closingListing,'closing')
  // This census follows all closing role reads, including both source formats.
  const finalListing=await listing()
  const finalRoles=[],finalHeld=[],closingByURL=new Map(closing.roles.map(r=>[r.url,r]))
  for(const row of finalListing.published){
   const role=closingByURL.get(row.url)
   if(!role)continue
   try{finalRoles.push(reconcileFinalCard(row,role,at))}
   catch(error){if(error.failureKind!=='parser_or_contract_error')throw error;finalHeld.push({url:row.url,phase:'final-census',reason:error.message})}
  }
  const membershipMatch=equal(listingFacts(openingListing),listingFacts(closingListing))&&equal(listingFacts(openingListing),listingFacts(finalListing))
  const detailsMatch=equal(stable(opening.roles),stable(closing.roles))
  const finalNativeInventoryMatch=membershipMatch&&detailsMatch&&finalHeld.length===0
  const held=[...opening.held,...closing.held,...finalHeld],reasons=[...new Set(held.map(h=>h.reason))]
  if(!membershipMatch)reasons.push('native listing membership or card facts changed')
  if(!detailsMatch)reasons.push('native full role criteria or identity changed');if([...opening.roles,...closing.roles].some(r=>r.reviewedCriteriaContextChanged))reasons.push('native written criteria context differs from reviewed original')
  const collectionCompleteBeforeLimit=reasons.length===0
  const india=finalRoles.filter(r=>r.geography.includesIndia)
  if(options.maxJobs!==undefined&&options.maxJobs<india.length)reasons.push('caller-job-limit')
  const complete=reasons.length===0,now=new Date().toISOString()
  const jobs=india.slice(0,options.maxJobs??india.length).map(role=>({
   source:'island',company:'Island',companyDomain:'island.io',companyCareerPage:BOARD,
   jobId:role.application.nativeId,title:role.title,location:role.geography.authoredWorkplace??role.location,country:'India',city:null,
   sourceUrl:role.url,applyUrl:role.application.url,link:role.application.url,atsPlatform:role.application.platform,
   sourceDescription:role.fullCriteria,jobDescription:role.fullCriteria,sourceNativeRole:role,
   sourceCountryEvidence:role.geography,sourceNativeCountry:role.nativeCountry,sourceCountryInferredFromLocation:role.geography.inferred,
   postingDate:projectedDate(role.dates.publications),closingDate:projectedDate(role.dates.expiries),sourceNativeDates:role.dates,
   sourceDetailComplete:true,sourceScopeComplete:complete,sourceListingComplete:complete,lifecycleCleanupAllowed:complete,
   applicationFlowExecuted:false,applicationSubmitted:false,scrapedAt:now,
  }))
  attachInventoryEvidence(jobs,{status:complete?(openingListing.published.length?'complete-inventory':'verified-empty'):'coverage-gap',
   firstParty:true,surface:BOARD,listingComplete:complete,lifecycleCleanupAllowed:complete,pagesFetched:receipts.length,
   reportedTotal:complete?openingListing.published.length:null,indiaFacetCount:complete?india.length:null,verifiedAt:now,
   reason:complete?'all-published-native-role-identities-workplaces-and-criteria-reconciled-with-final-census':reasons.join(';')})
  attachSourceObservationEvidence(jobs,{source:'island',recordKind:'vacancy-rows',observedRecordCount:openingListing.records.length,
   observedVacancyCount:openingListing.published.length,sourceScopeComplete:complete,companyGlobalTotal:null,companyIndiaTotal:null})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{configurable:true,value:{source:'island',
   observedListingCount:openingListing.records.length,publishedListingCount:openingListing.published.length,
   qualifiedPublishedRoles:finalRoles,suppressedCrossSourceDuplicates:openingListing.suppressed,
   qualifiedIndiaJobs:india.length,returnedJobs:jobs.length,held,coverageReasons:reasons,
   finalNativeInventoryMatch,closingMembershipMatch:membershipMatch,closingFullDetailsMatch:detailsMatch,
   closingInventoryAfterDetails:true,collectionCompleteBeforeLimit,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete,
   companyGlobalTotal:null,companyIndiaTotal:null,browserEquivalenceComplete:false,applicationSubmitted:false,
   openingListing,closingListing,finalListing,receipts}})
  io.signal.throwIfAborted();return jobs
 }finally{io.close()}
}
