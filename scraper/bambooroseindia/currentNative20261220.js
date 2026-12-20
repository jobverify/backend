import fs from 'node:fs'
import {document} from '../../scraper-support/shared/rmkNativePairHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,need,sha} from './currentRead20261220.js'
export const CAREERS='https://bamboorose.com/careers/',HOME='https://bamboorose.com/',HANDOFF='https://www.linkedin.com/company/bamboorose/jobs/'
const profile=JSON.parse(fs.readFileSync(new URL('./currentProfile20261220.json',import.meta.url)))
function careersDocument(text){
 need(sha(Buffer.from(text))===profile.careers.sha256,'current careers whole document changed')
 const d=document(text),anchors=d.nodes(n=>n.tag==='a'&&n.attrs.href===HANDOFF&&d.text(n)==='View Current Openings')
 need(anchors.length===2,'current literal public listing declaration differs')
 return{url:CAREERS,originalHTML:text,declaredHandoffAnchors:anchors.map(n=>({attributes:n.attrs,text:d.text(n)}))}
}
export async function runCurrentPublication(options,entry){
 const io=createCurrentReader(options,[[CAREERS,'html'],[HOME,'html']],{entry,maxReads:3,roleURL:url=>url===HANDOFF})
 const audit={source:'bambooroseindia',originalCorporateDocuments:[],declaredHandoff:HANDOFF,rawHandoffBody:null,
  qualifiedIndiaJobs:null,companyIndiaTotal:null,companyGlobalTotal:null,sourceScopeComplete:false,sourceListingComplete:false,
  lifecycleCleanupAllowed:false,companyInventoryQualified:false,browserActivationVerified:false,programmesExecuted:false,
  applicationEndpointFetched:false,applicationsSubmitted:false,qualificationHold:'Corporate hiring declarations and employee testimonials are not vacancy inventory; current external listing/full criteria/India eligibility/company channels remain unqualified.'}
 let ready=false
 try{
  const careers=await io.read(CAREERS);audit.originalCorporateDocuments.push(careersDocument(careers.text))
  const home=await io.read(HOME);need(home.sha256===profile.homepage.sha256,'current corporate whole document changed')
  const d=document(home.text);need(d.nodes(n=>n.tag==='a'&&n.attrs.href===CAREERS).length>0,'current corporate Careers link differs')
  audit.originalCorporateDocuments.push({url:HOME,originalHTML:home.text})
  io.allowNativeDetail(HANDOFF);const external=await io.read(HANDOFF);audit.rawHandoffBody=external.text
  Object.assign(audit,io.stats());const jobs=[]
  attachSourceObservationEvidence(jobs,{source:'bambooroseindia',recordKind:'hiring-signals',observedRecordCount:1,observedVacancyCount:0,sourceScopeComplete:false,companyIndiaTotal:null,companyGlobalTotal:null})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:CAREERS,firstParty:false,listingComplete:false,lifecycleCleanupAllowed:false,
   pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason:audit.qualificationHold})
  io.check();ready=true;return jobs
 }catch(error){
  options.signal?.throwIfAborted()
  if(error&&typeof error==='object'&&Object.isExtensible(error)){Object.assign(error,{softFailure:true,abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false});Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,...io.stats()},configurable:true})}
  throw error
 }finally{io.close({checkCompletion:ready})}
}
