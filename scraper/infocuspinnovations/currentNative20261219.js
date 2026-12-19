import {isDeepStrictEqual} from 'node:util'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,beginCurrentDeadline,need} from './currentRead20261219.js'
import {readCurrentPublisher,readCurrentBoard,reconcileCurrentModels,SOURCE,COMPANY,CAREERS} from './currentModels20261219.js'
import profile from './currentProfile20261219.json' with {type:'json'}
export {beginCurrentDeadline} from './currentRead20261219.js'

export async function runCurrentInfoCusp(options={},entry=beginCurrentDeadline(),{maxJobs=null}={}){
 const io=createCurrentReader(options,profile.documents.map(p=>[p.url,p.kind]),{maxReads:8,entry})
 let completionReady=false;const audit={source:SOURCE,recordKind:'vacancy-rows',sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,productionWrites:false,publisherProgramsExecuted:false,wholeBrowserProgrammeDependencyQualified:false,holds:profile.permanentHolds,opening:null,closing:null,heldRecords:[],foreignRecords:[]}
 try{

  io.check()
  const acquire=async()=>{
   const originals=[];let home,publisher,native
   for(const [index,p]of profile.documents.entries()){
    const page=await io.read(p.url)
    if(index===0)home=readCurrentPublisher(page.text,'home')
    if(index===1)publisher=readCurrentPublisher(page.text,'careers')
    if(index===2)native=readCurrentBoard(page.text)
    if(index===3)need(page.sha256===p.sha256,'whole native consumer client programme changed')
    io.check();originals.push({url:p.url,body:page.text,sha256:page.sha256})
   }
   return {home,publisher,native,originals}
  }
  const opening=await acquire();audit.opening=opening
  const reconciled=reconcileCurrentModels(opening.publisher,opening.native);Object.assign(audit,reconciled)
  const closing=await acquire();audit.closing=closing
  need(isDeepStrictEqual(opening.home,closing.home)&&isDeepStrictEqual(opening.publisher,closing.publisher)&&isDeepStrictEqual(opening.native,closing.native),'closing full native model or first-party criteria changed')
  io.check()
  const observedAt=new Date().toISOString(),selected=Number.isInteger(maxJobs)&&maxJobs>0?reconciled.qualified.slice(0,maxJobs):reconciled.qualified
  let jobs=selected.map(({card,row})=>({...card.criteria,source:SOURCE,company:COMPANY,companyDomain:'infocusp.com',companyCareerPage:CAREERS,atsPlatform:'zoho-recruit',jobId:row.id,requisitionId:row.id,title:row.Posting_Title,location:row.Location.join(', ')+', India',city:row.City,state:row.State,country:'India',sourceNativeCountry:row.Country,sourceCountryInferredFromCity:false,sourceUrl:CAREERS,applyUrl:card.applyUrl,link:card.applyUrl,employmentType:row.Job_Type,department:null,experienceRequired:row.Work_Experience,postingDate:row.Date_Opened,closingDate:null,requiredSkills:[],sourceNativePayload:row,sourceNativePublisherPayload:card,sourceCountryEvidence:{kind:'explicit-native-country-corroborated-first-party-role-identity',originalCountry:row.Country,originalLocations:row.Location},sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,scrapedAt:observedAt}))
  Object.assign(audit,{observedRecordCount:opening.native.models.jobs.length,observedVacancyCount:opening.native.models.jobs.length,qualifiedIndiaRecords:jobs.length,fullNativeModelClosingEqual:true,closingComparisonScope:'complete parsed native models and first-party card criteria; browser execution and unrelated document programmes remain unqualified',acquisition:io.stats()})
  jobs=attachInventoryEvidence(jobs,{status:'coverage-gap',surface:CAREERS,firstParty:true,listingComplete:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,lifecycleCleanupAllowed:false,verifiedAt:observedAt,reason:profile.permanentHolds.join('; ')})
  jobs=attachSourceObservationEvidence(jobs,{source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:audit.observedRecordCount,observedVacancyCount:audit.observedVacancyCount,sourceScopeComplete:false})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});io.check();completionReady=true;return jobs
 }catch(error){

  if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,acquisition:io.stats()},configurable:true})
  throw error
 }finally{io.close({checkCompletion:completionReady})}
}
