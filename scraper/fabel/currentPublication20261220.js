import {isDeepStrictEqual} from 'node:util'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,need} from './currentRead20261220.js'

const HOME='https://www.fabelservices.net/',ADDRESS='Prestige Trade Center, 3rd Floor, Aerocity, New Delhi-110037'
const one=(nodes,label)=>{need(nodes.length===1,'missing/ambiguous current '+label);return nodes[0]}
function corporateModel(html){
 const raw=readNativeDocument(html),visible=readVisibleNativeDocument(html)
 const title=one(raw.nodes(n=>n.tag==='title'),'corporate title').raw
 const canonical=one(raw.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'),'corporate canonical').attrs.href
 need(title==='HOME | Fabel Services'&&new URL(canonical,HOME).href===HOME,'current corporate identity/canonical changed')
 const text=visible.text(one(visible.nodes(n=>n.tag==='root'),'corporate root'))
 need(/\bFabel Services Private Limited\b/.test(text)&&text.includes(ADDRESS),'current corporate legal identity/contact address changed')
 const links=visible.nodes(n=>n.tag==='a'&&n.attrs.href)
 need(links.some(n=>n.attrs.href.split('?')[0]==='mailto:info@fabelservices.net'&&visible.text(n)==='info@fabelservices.net'),'current corporate email changed')
 need(links.some(n=>n.attrs.href==='tel:9999208074'&&visible.text(n)==='9999208074'),'current corporate telephone changed')
 const recruitingLinks=links.filter(n=>/careers?|\bjobs?\b|recruit|vacanc|opening|hiring/i.test(n.attrs.href+' '+visible.text(n)))
  .map(n=>({url:new URL(n.attrs.href,HOME).href,text:visible.text(n),qualifiedRecruitmentAuthority:false}))
 return{title,canonical:new URL(canonical,HOME).href,legalName:'Fabel Services Private Limited',address:ADDRESS,email:'info@fabelservices.net',telephone:'9999208074',recruitingLinks}
}

export async function runCurrentPublication(options,entry){
 const io=createCurrentReader(options,[[HOME,'html']],{entry,maxReads:2})
 const audit={source:'fabel',configuredSurface:HOME,originalCorporateDocuments:[],observedRecruitingLinks:[],
  companyIdentityQualified:false,companyGlobalTotal:null,companyIndiaTotal:null,rawVacancyRecords:null,qualifiedIndiaJobs:null,
  sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,browserActivationVerified:false,
  programmesExecuted:false,formsSubmitted:false,closingIdentityMatched:false,
  qualificationHold:'Current configured corporate homepage and contact identity are observed, not a complete recruiting publication. No native vacancy list, criteria, explicit role country or company/India scope is established. Absent extracted vacancies or navigation does not establish company-zero; historical guessed careers routes are not requested.'}
 let ready=false
 try{
  const models=[]
  for(const phase of ['opening','closing']){
   const page=await io.read(HOME),record={url:HOME,phase,originalHTML:page.text,bodySHA256:page.sha256,status:page.status}
   audit.originalCorporateDocuments.push(record)
   record.model=corporateModel(page.text);io.check();models.push(record.model)
  }
  need(isDeepStrictEqual(models[0],models[1]),'current closing corporate identity/declaration changed')
  Object.assign(audit,{companyIdentityQualified:true,closingIdentityMatched:true,observedRecruitingLinks:models[0].recruitingLinks,transport:io.stats()})
  const jobs=[]
  attachSourceObservationEvidence(jobs,{source:'fabel',recordKind:'mixed',observedRecordCount:0,observedVacancyCount:0,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:HOME,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason:audit.qualificationHold})
  io.check();ready=true;return jobs
 }catch(error){
  options.signal?.throwIfAborted()
  if(error&&typeof error==='object'&&Object.isExtensible(error)){
   Object.assign(error,{softFailure:true,abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false})
   Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,transport:io.stats()},configurable:true})
  }
  throw error
 }finally{io.close({checkCompletion:ready})}
}
