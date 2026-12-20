import {readNativeDocument,decodeNativeEntities} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {beginCurrentDeadline,captureEntryOptions,createCurrentReader,need} from './currentRead20261220.js'
const home='https://www.baazigames.com/',title='BaaziGames | No Games Available at the Moment',notice='No games are available at the moment'

export async function runCurrentPublication(options,entry=beginCurrentDeadline()){
 const captured=captureEntryOptions(options,entry),io=createCurrentReader(captured,[[home,'html']],{entry,maxReads:2})
 const audit={source:'baazigames',originalCorporateDocuments:[],declaredRecruitmentLinks:[],unreadBrowserDependencies:[],
  rawVacancyRecords:null,qualifiedIndiaJobs:null,companyGlobalTotal:null,companyIndiaTotal:null,
  sourceScopeComplete:false,sourceListingComplete:false,companyInventoryQualified:false,lifecycleCleanupAllowed:false,
  browserActivationVerified:false,programmesExecuted:false,applicationsSubmitted:false,closingNoticeIdentityMatched:false,
  qualificationHold:'The configured first-party page publishes gaming-service unavailability, not recruitment inventory. It declares no current employer/search authority. Historical LinkedIn profile, company ID, search and job fixtures are not current authority. Vacancy/India/company totals and browser activation remain unknown; no company-zero or cleanup is authorized.'}
 let ready=false
 try{
  for(const phase of ['opening','closing']){
   const page=await io.read(home),original={url:home,phase,originalHTML:page.text,bodySHA256:page.sha256,corporateIdentityQualified:false}
   audit.originalCorporateDocuments.push(original)
   const document=readNativeDocument(page.text),titles=document.nodes(n=>n.tag==='title').map(n=>decodeNativeEntities(n.raw??'')),headings=document.nodes(n=>n.tag==='h1').map(n=>document.text(n))
   const descriptions=document.nodes(n=>n.tag==='meta'&&n.attrs.name==='description').map(n=>n.attrs.content)
   original.titles=titles;original.headings=headings;original.descriptionMetadata=descriptions
   need(titles.length===1&&titles[0]===title&&headings.length===1&&headings[0]===notice
    &&descriptions.length===1&&descriptions[0]==='No games are available at the moment. BaaziGames has discontinued all its gaming operations and services.','current configured publication identity differs')
   original.corporateIdentityQualified=true
   audit.declaredRecruitmentLinks.push(...document.nodes(n=>n.tag==='a'&&typeof n.attrs.href==='string').flatMap(n=>{
    const label=document.text(n),href=n.attrs.href
    if(!/career|recruit|vacanc|job(?:s|\b)|join.{0,12}team|open.{0,8}(?:role|position)/i.test(label+' '+href))return[]
    try{return[{from:home,phase,href:new URL(href,home).href,label,attributes:n.attrs,qualifiedRecruitmentAuthority:false}]}catch{return[]}
   }))
   audit.unreadBrowserDependencies.push(...document.nodes(n=>n.tag==='script'&&n.attrs.src||n.tag==='link'&&n.attrs.rel==='stylesheet').map(n=>({phase,tag:n.tag,attributes:n.attrs,unread:true,qualifiedRecruitmentAuthority:false})))
  }
  audit.closingNoticeIdentityMatched=true;Object.assign(audit,io.stats())
  const jobs=[]
  attachSourceObservationEvidence(jobs,{source:'baazigames',recordKind:'mixed',observedRecordCount:0,observedVacancyCount:0,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:home,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason:audit.qualificationHold})
  io.check();ready=true;return jobs
 }catch(error){
  captured.signal?.throwIfAborted()
  if(error&&typeof error==='object'&&Object.isExtensible(error)){Object.assign(error,{softFailure:true,abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false});Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,...io.stats()},configurable:true})}
  throw error
 }finally{io.close({checkCompletion:ready})}
}
