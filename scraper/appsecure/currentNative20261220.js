import fs from 'node:fs'
import {document} from '../../scraper-support/shared/rmkNativePairHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,need,sha} from './currentRead20261220.js'
const profile=JSON.parse(fs.readFileSync(new URL('./currentProfile20261220.json',import.meta.url)))
// These complete single-call string carriers stay raw and unqualified. They are
// not a browser programme proof; no Flight content is interpreted or executed.
export function corporateContext(html){
 const d=document(html),unqualifiedCarriers=[]
 const snapshot=node=>{
  let raw=node.raw??null
  if(node.tag==='script'&&!node.attrs.src&&!node.attrs.type&&typeof raw==='string'){
   const match=raw.match(/^self\.__next_f\.push\(\[1,("(?:[^"\\]|\\[\s\S])*")\]\);?$/)
   let stringCarrier=false
   if(match){try{stringCarrier=typeof JSON.parse(match[1])==='string'}catch{stringCarrier=false}}
   if(stringCarrier){unqualifiedCarriers.push({bytes:Buffer.byteLength(raw),sha256:sha(Buffer.from(raw)),attributes:node.attrs});raw={unqualifiedNextFlightStringPush:true}}
  }
  return{tag:node.tag,attributes:node.attrs,inactive:node.inactive===true,raw,children:node.children.map(child=>typeof child==='string'?child:snapshot(child))}
 }
 const model=snapshot(d.root)
 return{sha256:sha(Buffer.from(JSON.stringify(model))),unqualifiedCarriers}
}
export async function runCurrentPublication(options,entry){
 const io=createCurrentReader(options,[[profile.configured,'html']],{entry,maxReads:5,redirects:{[profile.configured]:{status:profile.redirectStatus,target:profile.location}},roleURL:url=>[profile.canonical,profile.nativeEmployer].includes(url)})
 const audit={source:'appsecure',rawDocuments:[],corporateContexts:[],hiringObservations:[],qualifiedIndiaJobs:null,companyIndiaTotal:null,companyGlobalTotal:null,
  sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,browserActivationVerified:false,
  companyInventoryQualified:false,programmesExecuted:false,applicationEndpointFetched:false,applicationsSubmitted:false,
  qualificationHold:'Generic current corporate careers invitation is not a vacancy. Current CSS/browser/programmes, native employer role identity/criteria/countries and company recruitment channels remain unqualified. No company zero or cleanup is authorized.'}
 let ready=false
 const corporate=async phase=>{
  const redirect=await io.read(profile.configured)
  if(redirect.status===200)audit.rawDocuments.push({url:profile.configured,phase,html:redirect.text})
  need(redirect.status===profile.redirectStatus&&redirect.location===profile.location,'current configured canonical redirect differs')
  io.allowNativeDetail(profile.canonical);const page=await io.read(profile.canonical)
  audit.rawDocuments.push({url:profile.canonical,phase,html:page.text})
  const context=corporateContext(page.text);audit.corporateContexts.push({phase,bodySHA256:page.sha256,...context,browserProgrammeQualified:false})
  const corporateOnly=context.sha256===profile.corporateOnlyContextSHA256
  need(context.sha256===profile.contextSHA256||corporateOnly,'current corporate recruitment/context declaration changed')
  const d=document(page.text),careers=d.nodes(n=>n.tag==='a'&&n.attrs.href===profile.careersHref&&d.text(n)===profile.careersLabel),employers=d.nodes(n=>n.tag==='a'&&n.attrs.href===profile.nativeEmployer)
  need(careers.length===(corporateOnly?0:1)&&employers.length===1,'current literal corporate recruitment declarations changed')
  const observation=corporateOnly?null:{recordType:'generic-careers-invitation',sourceURL:profile.canonical,href:careers[0].attrs.href,label:d.text(careers[0]),originalAttributes:careers[0].attrs,country:null,locationText:null,vacancyCount:null,activeRequisitionVerified:false,browserVisibilityQualified:false}
  return{contextSHA256:context.sha256,observation}
 }
 try{
  const opening=await corporate('opening')
  audit.declaredEmployerProfile=profile.nativeEmployer
  if(opening.observation){
   audit.hiringObservations.push(opening.observation)
   io.allowNativeDetail(profile.nativeEmployer);const employer=await io.read(profile.nativeEmployer)
   audit.rawDocuments.push({url:profile.nativeEmployer,phase:'opening',html:employer.text})
   if(/<title[^>]*>\s*(?:Just a moment|Access Denied|Attention Required|Security Verification|Sign in|Login)/i.test(employer.text))throw Object.assign(Error('Current native employer public access challenge'),{failureKind:'blocked_or_access_denied',softFailure:true,abortRetries:true})
  }else audit.qualificationHold='Matched corporate About pages declare a company social profile with no current recruitment destination. Native, India and company vacancy totals remain unknown.'
  const closing=await corporate('closing')
  need(closing.contextSHA256===opening.contextSHA256,'current corporate recruitment/context declaration changed between opening and closing')
  Object.assign(audit,io.stats())
  const jobs=[];attachSourceObservationEvidence(jobs,{source:'appsecure',recordKind:'hiring-signals',observedRecordCount:audit.hiringObservations.length,observedVacancyCount:0,sourceScopeComplete:false,companyIndiaTotal:null,companyGlobalTotal:null})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:profile.canonical,firstParty:!opening.observation,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason:audit.qualificationHold})
  io.check();ready=true;return jobs
 }catch(error){
  options.signal?.throwIfAborted()
  if(error&&typeof error==='object'&&Object.isExtensible(error)){Object.assign(error,{softFailure:true,abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false});Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,...io.stats()},configurable:true})}
  throw error
 }finally{io.close({checkCompletion:ready})}
}
