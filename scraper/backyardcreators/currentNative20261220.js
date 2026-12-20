import fs from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {document} from '../../scraper-support/shared/rmkNativePairHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,need,sha} from './currentRead20261220.js'

export const CAREERS='https://www.backyardcreators.com/careers',HOME='https://www.backyardcreators.com/'
const profile=JSON.parse(fs.readFileSync(new URL('./currentProfile20261220.json',import.meta.url)))
const one=(rows,label)=>{need(rows.length===1,'missing/ambiguous current '+label);return rows[0]}
export function readCurrentPublication(html){
 need(sha(Buffer.from(html))===profile.careers.sha256,'current careers whole document changed')
 const d=document(html),heading=one(d.nodes(n=>n.tag==='h1'),'role heading')
 need(d.text(heading)===profile.title,'current role title changed')
 const script=one(d.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json'&&!n.attrs.src),'original typed role')
 const model=JSON.parse(script.raw),address=model.jobLocation?.address
 need(model['@type']==='JobPosting'&&model.title===profile.title&&model.hiringOrganization?.name==='Backyard Creators'
  &&address?.addressCountry===profile.nativeCountryCode&&address.addressLocality==='Struer','current role/employer/typed country differs')
 const main=one(d.nodes(n=>n.tag==='main'),'written role criteria')
 return{recordKind:'unqualified-advertised-foreign-role',title:model.title,nativeWorkplaceCountry:profile.nativeCountryName,
  originalNativeCountry:address.addressCountry,originalNativeRole:model,originalWrittenCriteria:d.text(main),originalHTML:html,
  originalApplicationLinks:d.nodes(n=>n.tag==='a'&&/^(?:mailto:|https:\/\/(?:mail\.google\.com|outlook\.office\.com)\/)/.test(n.attrs.href??'')).map(n=>n.attrs.href),
  sourceDetailComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
  qualificationHold:'Exact observed foreign workplace retained; full native criteria/schema agreement, browser/application activation and company channels unqualified.'}
}
export async function runCurrentPublication(options,entry){
 const io=createCurrentReader(options,[[CAREERS,'html'],[HOME,'html']],{entry,maxReads:4}),observations=[]
 const audit={source:'backyardcreators',nativeObservations:[],observations,companyGlobalTotal:null,companyIndiaTotal:null,
  sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,companyInventoryQualified:false,
  browserActivationVerified:false,applicationEndpointFetched:false,applicationsSubmitted:false,programmesExecuted:false}
 let ready=false
 try{
  for(const phase of['opening','closing']){
   const career=await io.read(CAREERS),role=readCurrentPublication(career.text)
   const home=await io.read(HOME);need(home.sha256===profile.homepage.sha256,'current corporate whole document changed')
   const d=document(home.text);need(d.nodes(n=>n.tag==='a'&&n.attrs.href==='/careers').length>0,'current corporate Careers handoff unavailable')
   observations.push({phase,role,originalCorporateHTML:home.text})
  }
  need(isDeepStrictEqual(observations[0].role,observations[1].role),'current closing role publication changed')
  audit.nativeObservations=[observations[0].role];Object.assign(audit,io.stats())
  const jobs=[]
  attachSourceObservationEvidence(jobs,{source:'backyardcreators',recordKind:'vacancy-rows',observedRecordCount:1,observedVacancyCount:1,sourceScopeComplete:false,companyIndiaTotal:null,companyGlobalTotal:null})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:CAREERS,firstParty:false,listingComplete:false,lifecycleCleanupAllowed:false,
   pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason:'One current Denmark role retained as an unqualified observation; India/company totals, full criteria, application and other channels unknown.'})
  io.check();ready=true;return jobs
 }catch(error){
  options.signal?.throwIfAborted()
  if(error&&typeof error==='object'&&Object.isExtensible(error)){Object.assign(error,{softFailure:true,abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false});Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,...io.stats()},configurable:true})}
  throw error
 }finally{io.close({checkCompletion:ready})}
}
