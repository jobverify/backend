import {readNativeDocument,decodeNativeEntities} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {beginCurrentDeadline,captureEntryOptions,createCurrentReader,need} from './currentRead20261220.js'
const home='https://clearquote.io/'
const homepageTitles = new Set([
 'ClearQuote | Reducing Fleet Damage for Commercial & Rental Fleets',
 'ClearQuote: AI Vehicle Inspection App to Reduce Fleet Damage',
])

export async function runCurrentCorporatePublication(options,entry=beginCurrentDeadline()){
 const captured=captureEntryOptions(options,entry),io=createCurrentReader(captured,[[home,'html']],{entry,maxReads:2})
 const audit={source:'clearquote',originalCorporateDocuments:[],declaredRecruitmentLinks:[],unqualifiedStructuredVacancyDeclarations:[],
  rawVacancyRecords:null,qualifiedIndiaJobs:null,sourceScopeComplete:false,sourceListingComplete:false,
  companyInventoryQualified:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,
  browserActivationVerified:false,programmesExecuted:false,applicationsSubmitted:false,closingIdentityMatched:false,
  qualificationHold:'Configured corporate homepage observations only. Browser programmes/styles and recruitment inventory remain unqualified. No vacancy, country, company-zero or cleanup authority follows from absent extracted recruitment links.'}
 let ready=false
 try{
  for(const phase of ['opening','closing']){
   const page=await io.read(home),original={url:home,phase,originalHTML:page.text,bodySHA256:page.sha256,qualified:false}
   audit.originalCorporateDocuments.push(original)
   const document=readNativeDocument(page.text),titles=document.nodes(n=>n.tag==='title').map(n=>decodeNativeEntities(n.raw??''))
   const canonical=document.nodes(n=>n.tag==='link'&&(n.attrs.rel??'').split(/\s+/).some(value=>value.toLowerCase()==='canonical')).map(n=>{
    try{return new URL(n.attrs.href,home).href}catch{return null}
   })
   original.titles=titles;original.canonicalURLs=canonical
   need(titles.length===1&&homepageTitles.has(titles[0])&&canonical.length===1&&canonical[0]===home,'current corporate homepage identity differs')
   original.qualified=true
   const links=document.nodes(n=>n.tag==='a'&&typeof n.attrs.href==='string').flatMap(n=>{
    const label=document.text(n),rawHref=n.attrs.href
    if(!/career|recruit|vacanc|job(?:s|\b)|join.{0,12}team|open.{0,8}(?:role|position)/i.test(label+' '+rawHref))return[]
    try{return[{from:home,phase,href:new URL(rawHref,home).href,label,attributes:n.attrs,qualifiedRecruitmentAuthority:false}]}catch{return[]}
   })
   audit.declaredRecruitmentLinks.push(...links)
   for(const node of document.nodes(n=>n.tag==='script'&&(n.attrs.type??'').toLowerCase()==='application/ld+json')){
    let value;try{value=JSON.parse(node.raw??'')}catch{continue}
    const pending=[value];let visited=0
    while(pending.length){const item=pending.pop();if(!item||typeof item!=='object')continue;need(++visited<=4096,'structured document traversal exceeds current bound');const types=Array.isArray(item['@type'])?item['@type']:[item['@type']];if(types.includes('JobPosting'))audit.unqualifiedStructuredVacancyDeclarations.push({phase,rawScript:node.raw,record:item,qualified:false});pending.push(...Object.values(item))}
   }
  }
  audit.closingIdentityMatched=true;Object.assign(audit,io.stats())
  const jobs=[]
  attachSourceObservationEvidence(jobs,{source:'clearquote',recordKind:'mixed',observedRecordCount:0,observedVacancyCount:0,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:home,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason:audit.qualificationHold})
  io.check();ready=true;return jobs
 }catch(error){
  captured.signal?.throwIfAborted()
  if(error&&typeof error==='object'&&Object.isExtensible(error)){Object.assign(error,{softFailure:true,abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false});Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,...io.stats()},configurable:true})}
  throw error
 }finally{io.close({checkCompletion:ready})}
}
