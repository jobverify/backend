import {readNativeDocument,decodeNativeEntities} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,need} from './currentRead20261220.js'
const HOME='https://apisero.com/',HANDOFF='https://us.nttdata.com/en/about-us/content/acquisitions/apisero-is-now-ntt-data',ABOUT='https://www.nttdata.com/en-us/about-us',CAREERS='https://www.nttdata.com/en-us/careers'
const hold='The configured APISero entry declares a parent-company redirect and NTT DATA careers handoffs. Exact APISero vacancy scope, parent board coverage, criteria, India eligibility and client activation remain unqualified. This is a hiring-channel observation, not company-zero inventory.'
const attach=(jobs,audit,pages,observedRecordCount)=>{
 attachSourceObservationEvidence(jobs,{source:'apisero',recordKind:'hiring-signals',observedRecordCount,observedVacancyCount:0,sourceScopeComplete:false,companyIndiaTotal:null,companyGlobalTotal:null})
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 attachInventoryEvidence(jobs,{status:'coverage-gap',surface:HOME,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:pages,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason:hold})
 return jobs
}
export function holdLegacyPages(pages){return attach([],{source:'apisero',legacyCallbackDiagnostic:true,originalDocuments:pages,sourceScopeComplete:false,companyIndiaTotal:null,companyGlobalTotal:null,lifecycleCleanupAllowed:false,qualificationHold:hold},pages.length,0)}
const identify=(html,url,title,heading)=>{
 const document=readNativeDocument(html),titles=document.nodes(node=>node.tag==='title').map(node=>decodeNativeEntities(node.raw??'')),visible=readVisibleNativeDocument(html,{strict:true})
 need(titles.length===1&&titles[0]===title,'current parent title identity changed')
 need(document.nodes(node=>node.tag==='link'&&node.attrs.rel==='canonical'&&node.attrs.href===url).length===1,'current parent canonical identity changed')
 need(visible.nodes(node=>node.tag==='h1'&&visible.text(node)===heading).length===1,'current parent heading identity changed')
 return visible
}
export async function runCurrentPublication(options,entry){
 const io=createCurrentReader(options,[HOME,HANDOFF,ABOUT,CAREERS].map(url=>[url,'html']),{entry,maxReads:4,redirects:{[HOME]:{status:302,target:HANDOFF},[HANDOFF]:{status:302,target:ABOUT}}})
 const audit={source:'apisero',configuredEntry:HOME,originalDocuments:[],declaredRecruitmentLinks:[],rawVacancyRecords:null,qualifiedIndiaJobs:null,
  sourceScopeComplete:false,sourceListingComplete:false,companyIndiaTotal:null,companyGlobalTotal:null,companyInventoryQualified:false,
  lifecycleCleanupAllowed:false,browserActivationVerified:false,programmesExecuted:false,applicationEndpointFetched:false,applicationsSubmitted:false,qualificationHold:hold}
 const retain=(url,page)=>audit.originalDocuments.push({url,status:page.status,location:page.location,bodyNotRead:page.bodyNotRead??false,originalHTML:page.text,bodySHA256:page.sha256,qualified:false})
 let ready=false
 try{
  for(const[url,target]of[[HOME,HANDOFF],[HANDOFF,ABOUT]]){const page=await io.read(url);retain(url,page);need(page.status===302&&page.location===target,'current literal parent redirect is no longer present')}
  const about=await io.read(ABOUT);retain(ABOUT,about)
  const parent=identify(about.text,ABOUT,'About us | NTT DATA','About us'),declared=parent.nodes(node=>node.tag==='a'&&node.attrs.href==='/en-us/careers'&&parent.text(node)==='See career opportunities')
  need(declared.length>0,'current parent lacks the declared careers link')
  audit.declaredRecruitmentLinks.push({from:ABOUT,href:CAREERS,label:'See career opportunities'})
  const careers=await io.read(CAREERS);retain(CAREERS,careers)
  const document=identify(careers.text,CAREERS,'Accelerate your career | NTT DATA','Accelerate your career')
  const links=document.nodes(node=>node.tag==='a'&&typeof node.attrs.href==='string').flatMap(node=>{
   const label=document.text(node),href=node.attrs.href
   if(!/career|talent|recruit|opportunit|apply|jobs/i.test(label+' '+href))return[]
   try{return[{from:CAREERS,href:new URL(href,CAREERS).href,label,attributes:node.attrs}]}catch{return[]}
  })
  need(links.some(link=>link.href==='https://careers.nttdata.com/'&&link.label==='Search careers'),'current parent careers declaration changed')
  audit.declaredRecruitmentLinks.push(...links);Object.assign(audit,io.stats());const jobs=attach([],audit,io.stats().requests,1)
  io.check();ready=true;return jobs
 }catch(error){
  options.signal?.throwIfAborted()
  if(error&&typeof error==='object'&&Object.isExtensible(error)){Object.assign(error,{softFailure:true,abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false});Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,...io.stats()},configurable:true})}
  throw error
 }finally{io.close({checkCompletion:ready})}
}
