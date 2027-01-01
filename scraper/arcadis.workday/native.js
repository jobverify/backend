import {createFirstPartyHTMLScraper} from '../../scraper-support/shared/firstPartyHtmlJobs.js'
import {runApiPortalScraper} from '../../scraper-support/apiPortal/engine.js'
import {expandApiPortalProviderTemplate} from '../../scraper-support/providers/apiPortalTemplates.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {requireNative} from '../../scraper-support/shared/nativeJobPosting.js'
import {createSourceConfig,SOURCE,COMPANY,ORIGIN,DOMAIN,BOARD,indiaSearchURL,searchURL} from './parser.js'
export const collect=(options={})=>createFirstPartyHTMLScraper(createSourceConfig({
  ...options, indiaSearch: options.indiaSearch !== false,
})).collect(options)
export async function runNative(options={}){
 const result=await collect(options);if(!result.jobs.length&&result.failures.length)throw Object.assign(Error('Arcadis native collection incomplete;cleanup forbidden'),{name:'NativeHTMLIncompleteError',code:'NATIVE_HTML_INCOMPLETE',nativeEvidence:result})
 const byID=new Map(result.jobs.map(f=>[f.id,f])),records=result.jobs.map(f=>({...f.nativeDetail,verifiedIndiaLocation:f.indiaLocations.map(l=>l.location).join(' / ')}))
 const provider=expandApiPortalProviderTemplate({source:SOURCE,companyName:COMPANY,companyCareerPage:BOARD,countryFilter:'India',atsPlatform:'eightfold',template:'eightfold',templateOptions:{host:new URL(ORIGIN).hostname,domain:DOMAIN},config:{pagination:{strategy:'single-page'},mapping:{location:'verifiedIndiaLocation',applyUrl:{path:'data',valuePath:'verifiedApplyURL'}},detail:{concurrency:2}}})
 const mapped=await runApiPortalScraper({provider,fetchJson:async url=>{const u=new URL(url);if(u.pathname==='/api/pcsx/search')return{data:{positions:records,count:records.length}};requireNative(u.pathname==='/api/pcsx/position_details','Unexpected local Eightfold replay endpoint');const f=byID.get(u.searchParams.get('position_id'));requireNative(f,'Unobserved local Eightfold detail replay');return{data:{...f.nativeDetail,verifiedApplyURL:f.nativeApplicationURL}}}})
 requireNative(mapped.length===records.length,'Shared Eightfold mapper dropped validated Arcadis role')
 const scoped = options.indiaSearch !== false
 const complete = scoped && result.handoffVerified && result.listingPaginationComplete && result.closingInventoryMatches
   && result.failures.length === 0 && mapped.length > 0 && mapped.length === result.nativeReportedTotal
   && mapped.length === result.listingRecords.length && mapped.length === result.observedListingCount
 const{jobs:details,retainedResponses,listingRecords,unknownRawFailures,...summary}=result,compact={...summary,extractedDetailJobs:details.length,listingRecordCount:listingRecords.length,unknownRawFailureCount:unknownRawFailures.length,fullBatchEvidenceOnFirstExtractedJob:true,retainedResponses:retainedResponses.map(({url,status,bodyBytes,bodySHA256,requestedAt,completedAt})=>({url,status,bodyBytes,bodySHA256,requestedAt,completedAt}))}
 const jobs=mapped.map((j,index)=>{const f=byID.get(String(j.jobId)),d=f.nativeDetail;requireNative(j.applyUrl===f.nativeApplicationURL&&j.sourceUrl===f.sourceURL,'Shared mapper changed native public/application identity');const cities=[...new Set(f.indiaLocations.map(l=>l.city).filter(Boolean))];return{...j,jobId:f.id,requisitionId:d.displayJobId,city:cities.length===1&&f.indiaLocations.every(l=>l.city)?cities[0]:null,locations:f.indiaLocations.map(l=>l.location),country:'India',postingDate:new Date(d.postedTs*1000).toISOString(),closingDate:null,remoteStatus:{onsite:'On-site',hybrid:'Hybrid',remote:'Remote'}[d.workLocationOption]||null,jobDescription:d.jobDescription,sourceDescription:d.jobDescription,nativePostedTs:d.postedTs,nativeCreationTs:d.creationTs??null,nativeExternalPostingDate:d.efcustomTextExternallyPostedDate[0],nativeATSJobID:d.atsJobId,nativeStandardizedLocations:d.standardizedLocations,nativeLocationLabels:d.locations,nativeFacts:f,nativeApplicationURL:f.nativeApplicationURL,applicationLinkSource:'native-external-application-link',applicationsVisited:false,firstEverPublication:null,legalEmployer:null,sourceScopeComplete:false,lifecycleCleanupAllowed:false,sourceListingComplete:complete,sourceDetailComplete:true,sourceDetailStatus:'complete',nativeCollectionEvidence:index===0?result:compact}})
 Object.defineProperty(jobs,Symbol.for('jobverify.native-html-evidence'),{value:result})
 return attachInventoryEvidence(jobs, {
   status: complete ? 'complete-inventory' : 'coverage-gap',
   surface: scoped ? indiaSearchURL(0) : searchURL(0),
   firstParty: result.handoffVerified === true, listingComplete: complete, lifecycleCleanupAllowed: false,
   pagesFetched: result.pagesFetched, reportedTotal: result.nativeReportedTotal,
   indiaFacetCount: complete ? jobs.length : scoped ? null : result.candidateDetails ?? null,
   verifiedAt: complete ? (options.now ?? (() => new Date().toISOString()))() : null,
   reason: complete ? 'All public Arcadis India search pages and role details reconciled.'
     : 'Arcadis public India inventory or native role details remain incomplete.',
 })
}
