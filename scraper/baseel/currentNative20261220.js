import {readNativeDocument,decodeNativeEntities} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,need,beginCurrentDeadline,captureEntryOptions} from './currentRead20261220.js'
const homes=['https://baseel.com/','https://baseel.in/'],titles=['Professional IT Consultant for Your Business - Baseel Partners LLP.','Data Privacy & Compliance Automation Platform | Baseel']

export async function runCurrentCorporatePublication(options,entry=beginCurrentDeadline()){
 options=captureEntryOptions(options,entry)
 const io=createCurrentReader(options,homes.map(url=>[url,'html']),{maxReads:2,entry})
 const audit={source:'baseel',originalCorporateDocuments:[],declaredRecruitmentLinks:[],rawVacancyRecords:null,
  qualifiedIndiaJobs:null,sourceScopeComplete:false,sourceListingComplete:false,companyInventoryQualified:false,
  companyIndiaTotal:null,companyGlobalTotal:null,lifecycleCleanupAllowed:false,browserActivationVerified:false,
  programmesExecuted:false,applicationEndpointFetched:false,applicationsSubmitted:false,
  qualificationHold:'The two configured corporate publications are observations only. Client activation, recruitment channels, vacancy records and India eligibility remain unqualified; absent homepage links do not prove company vacancy absence.'}
 let ready=false
 try{
  for(const [index,url] of homes.entries()){
   const page=await io.read(url),original={url,originalHTML:page.text,bodySHA256:page.sha256,titles:[],qualified:false}
   audit.originalCorporateDocuments.push(original)
   const document=readNativeDocument(page.text)
   const pageTitles=document.nodes(node=>node.tag==='title').map(node=>decodeNativeEntities(node.raw??''))
   original.titles=pageTitles
   need(pageTitles.length===1&&pageTitles[0]===titles[index],'current corporate homepage title identity differs')
   need(document.nodes(node=>node.tag==='a'&&node.attrs.href==='mailto:contactus@baseel.com').length>0,'current corporate shared-contact identity differs')
   const declarations=document.nodes(node=>node.tag==='a'&&typeof node.attrs.href==='string').flatMap(node=>{
    const label=document.text(node),href=node.attrs.href
    if(!/career|recruit|vacanc|job(?:s|\b)|join.{0,12}team|open.{0,8}(?:role|position)/i.test(label+' '+href))return[]
    try{return[{href:new URL(href,url).href,label,attributes:node.attrs}]}catch{return[]}
   })
   delete original.qualified
   audit.declaredRecruitmentLinks.push(...declarations.map(value=>({from:url,...value})))
  }
  Object.assign(audit,io.stats());const jobs=[]
  attachSourceObservationEvidence(jobs,{source:'baseel',recordKind:'mixed',observedRecordCount:0,observedVacancyCount:0,sourceScopeComplete:false,companyIndiaTotal:null,companyGlobalTotal:null})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:homes[0],firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason:audit.qualificationHold})
  io.check();ready=true;return jobs
 }catch(error){
  options.signal?.throwIfAborted()
  if(error&&typeof error==='object'&&Object.isExtensible(error)){Object.assign(error,{softFailure:true,abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false});Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,...io.stats()},configurable:true})}
  throw error
 }finally{io.close({checkCompletion:ready})}
}
