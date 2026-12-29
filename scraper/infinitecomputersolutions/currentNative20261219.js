import {isDeepStrictEqual} from 'node:util'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,beginCurrentDeadline,need,sha} from './currentRead20261219.js'
import {nativeContext} from './currentContext20261219.js'
import profile from './currentProfile20261219.json' with {type:'json'}
import {featuredIndiaCandidates,isCurrentFeaturedRoleURL,readCurrentFeaturedPublicBoard} from './featuredPublicBoard.js'
export {beginCurrentDeadline} from './currentRead20261219.js'

const currentCorporateSHA256='419fa8974d5509a4b74cffa9232db4c771e214930a824b7d78a49e74a590da16'

// Input values are retained verbatim in originals/models, never executed or
// interpreted as session/cryptographic parameters. None authorizes a returned
// India job. All remaining native markup/programme/ancestry bytes stay pinned.
function nativeDocument(text,expected){
 const {doc,...context}=nativeContext(text)
 need(isDeepStrictEqual(context,expected),'whole native document or known unqualified login carrier context changed')
 return doc
}
function inputModel(doc,id){const nodes=doc.nodes(n=>n.tag==='input'&&n.attrs.id===id);need(nodes.length===1&&!nodes[0].inert,'current native model owner inactive or ambiguous');return JSON.parse(nodes[0].attrs.value)}
function currentCorporate(text){
 const hash=sha(text),current=hash===currentCorporateSHA256
 need((current||hash===profile.corporateSHA256)&&isDeepStrictEqual(activeHead(text).titles,profile.corporateTitles),'whole corporate publisher context changed')
 const doc=readNativeDocument(text),links=doc.nodes(n=>n.tag==='a'&&!n.inert&&n.attrs.href===profile.nativeUrl+'#home'&&doc.text(n)==='Explore Open Roles')
 need(links.length===3,'literal current corporate native handoff changed')
 // CSS/browser visibility and every other recruitment channel remain held.
 return current
}
function currentSearch(text){
 const data=inputModel(nativeDocument(text,profile.nativeContext),'searchResults')
 need(isDeepStrictEqual(Object.keys(data),profile.searchKeys)&&Number.isSafeInteger(data.TotalCount)&&data.TotalCount>=10&&data.TotalCount<=1000000,'native search envelope changed')
 need(sha(JSON.stringify(data.HotJobs))===profile.hotJobsSHA256,'reviewed native HotJobs records changed')
 return data
}
function currentDetail(text,expected,hot){
 const model=inputModel(nativeDocument(text,expected.context),'preLoadJSON'),job=model.Jobdetails,q=hot.Questions,field=name=>q.find(p=>p.QuestionName===name)?.Value
 need(isDeepStrictEqual(Object.keys(model),expected.preloadKeys)&&model.JobId===expected.id&&job?.Link===expected.url&&job.JobSiteId==='5008'&&job.isActive===true&&job.Title===field('jobtitle')&&job.AutoOptionalReqId===field('autoreq'),'native detail identity/schema changed')
 need(sha(JSON.stringify(job))===expected.jobdetailsSHA256&&sha(JSON.stringify(model.JobDetailFieldsToDisplay))===expected.displaySHA256,'native full original detail criteria/display changed')
 return model
}
export async function runCurrentInfinite(options={},entry=beginCurrentDeadline()){
 const io=createCurrentReader(options,profile.documents.map(p=>[p.url,p.kind]),{maxReads:34,entry,roleURL:isCurrentFeaturedRoleURL,redirects:{[profile.entryUrl]:{status:301,target:profile.careersUrl}}});let completionReady=false
 const audit={source:profile.source,recordKind:'vacancy-rows',productionWrites:false,publisherProgramsExecuted:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,companyGlobalTotal:null,companyIndiaTotal:null,corporateNativeHandoffVisibilityQualified:false,wholeBrowserProgrammeDependencyQualified:false,hiddenLoginFormQualified:false,fullBrowserDocumentEquivalent:false,protectedParametersInterpreted:false,publicPOSTIssued:false,holds:profile.permanentHolds,opening:null,closing:null,heldRecords:[],qualifiedIndiaRecords:0}
 try{
  need(options.maxJobs===undefined&&options.maxPages===undefined,'inventory caps are unsupported');io.check()
  const acquire=async()=>{
   const originals=[],models={search:null,details:[]}
   for(const [index,p]of profile.documents.entries()){
    const page=await io.read(p.url);io.check()
    if(index===0)need(page.status===301&&page.location===profile.careersUrl,'canonical own redirect changed')
    else if(index===1){
     if(currentCorporate(page.text)){
      const board=await io.read(profile.nativeUrl)
      return{originals:[...originals,{url:p.url,sha256:page.sha256},{url:profile.nativeUrl,sha256:board.sha256}],
       featured:await readCurrentFeaturedPublicBoard(board,io)}
     }
    }
    else if(index===2)models.search=currentSearch(page.text)
    else if(index<7)need(page.sha256===p.sha256,'whole declared native programme changed')
    else{const expected=profile.detailModels[index-7],hot=models.search.HotJobs.Job[index-7];need(hot.Link===expected.url&&hot.Questions.find(q=>q.QuestionName==='reqid')?.Value===expected.id,'native current detail Link membership changed');models.details.push({id:expected.id,url:p.url,model:currentDetail(page.text,expected,hot)})}
    originals.push({url:p.url,body:page.text,sha256:page.sha256})
   }
   return{originals,models}
  }
  const opening=await acquire();audit.opening=opening
  const closing=await acquire();audit.closing=closing
  if(opening.featured||closing.featured){
   need(opening.featured&&closing.featured&&isDeepStrictEqual(opening.featured,closing.featured),'current featured public worksites changed at closing')
   const active=closing.featured.details.filter(role=>role.active),jobs=featuredIndiaCandidates(closing.featured)
   const published=new Set(jobs.map(job=>job.jobId)),transport=io.stats()
   Object.assign(audit,{observedRecordCount:active.length,observedVacancyCount:active.length,qualifiedIndiaRecords:jobs.length,
    advertisedNativeTotalUnqualified:closing.featured.advertisedTotal,featuredPublicRosterReconciled:true,
    heldRecords:active.filter(role=>!published.has(role.id)),acquisition:transport})
   attachSourceObservationEvidence(jobs,audit)
   Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
   attachInventoryEvidence(jobs,{status:'coverage-gap',surface:profile.careersUrl,firstParty:true,listingComplete:false,
    pagesFetched:transport.requests,reportedTotal:null,indiaFacetCount:null,lifecycleCleanupAllowed:false,
    verifiedAt:new Date().toISOString(),reason:'Current official publisher and featured job details match. The complete native vacancy roster and India inventory remain unverified.'})
   io.check();completionReady=true
   return jobs
  }
  need(isDeepStrictEqual(opening.models.search.HotJobs,closing.models.search.HotJobs)&&opening.models.search.TotalCount===closing.models.search.TotalCount&&isDeepStrictEqual(opening.models.details.map(r=>({id:r.id,job:r.model.Jobdetails,display:r.model.JobDetailFieldsToDisplay})),closing.models.details.map(r=>({id:r.id,job:r.model.Jobdetails,display:r.model.JobDetailFieldsToDisplay}))),'closing complete observed native record/criteria disagreement')
  audit.heldRecords=opening.models.details.map(r=>({jobId:r.id,sourceURL:r.url,country:null,sourceCountryInferredFromCity:false,sourceDetailComplete:false,nativeListingRecord:opening.models.search.HotJobs.Job.find(j=>j.Link===r.url),nativeModel:r.model,reasons:[...profile.permanentHolds]}))
  Object.assign(audit,{observedRecordCount:audit.heldRecords.length,observedVacancyCount:audit.heldRecords.length,advertisedNativeTotalUnqualified:opening.models.search.TotalCount,fullObservedNativeCriteriaClosingEqual:true,closingComparisonScope:'entire observed HotJobs, advertised total, native Jobdetails and complete JobDetailFieldsToDisplay; all other input models and rendered/browser/CSS scope remain unqualified',originalModels:{opening:opening.models,closing:closing.models},acquisition:io.stats()});io.check()
  let jobs=attachInventoryEvidence([],{status:'coverage-gap',surface:profile.careersUrl,firstParty:true,listingComplete:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,lifecycleCleanupAllowed:false,verifiedAt:new Date().toISOString(),reason:profile.permanentHolds.join('; ')})
  jobs=attachSourceObservationEvidence(jobs,{source:profile.source,recordKind:'vacancy-rows',observedRecordCount:audit.observedRecordCount,observedVacancyCount:audit.observedVacancyCount,sourceScopeComplete:false})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});io.check();completionReady=true;return jobs
 }catch(error){if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,acquisition:io.stats()},configurable:true});throw error}
 finally{io.close({checkCompletion:completionReady})}
}
