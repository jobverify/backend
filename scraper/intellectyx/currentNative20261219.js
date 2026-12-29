import {readFileSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,need,beginCurrentDeadline} from './currentRead20261219.js'
const profiles=['./currentProfile20261219.json','./currentProfile20261229.json']
 .map(name=>JSON.parse(readFileSync(new URL(name,import.meta.url))))
const HOME='https://www.intellectyx.com/',CAREERS=HOME+'careers/'
const holds=['generic-resume-intake-does-not-establish-current-vacancies','whole-browser-programme-dependency-rendering-and-company-scope-unqualified']
function publisher(html,index){
 const doc=readNativeDocument(html),url=index===0?HOME:CAREERS
 const title=index===0?'Enterprise AI Consulting & Development Company | Intellectyx':'Enterprise AI Careers | Join Intellectyx'
 need(isDeepStrictEqual(activeHead(html).titles,[title])&&!doc.nodes(n=>n.tag==='base').length,'current publisher identity/base changed')
 const canonical=doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical')
 need(canonical.length===1&&canonical[0].attrs.href===url,'current own canonical changed')
 need(doc.nodes(n=>n.tag==='a'&&n.attrs.href==='/careers/').length>0,'current declared careers link changed')
 return doc
}
function intake(doc){
 const anchors=doc.nodes(n=>n.tag==='a'&&n.attrs.href==='mailto:recruitment@intellectyx.com'&&doc.text(n)==='recruitment@intellectyx.com')
 need(anchors.length===1,'unique current general resume intake changed')
 need(doc.nodes(n=>n.tag==='h2'&&doc.text(n).includes('Send Us Your Resume.')).length===1,'current general intake heading changed')
 return {nativeId:null,recordKind:'general-resume-intake',sourceURL:CAREERS,recipient:'recruitment@intellectyx.com',anchorAttributes:anchors[0].attrs,anchorText:doc.text(anchors[0]),actualVacancyIdentityQualified:false,country:null,jobDescription:null,sourceDetailComplete:false,holds}
}
export async function runCurrentIntellectyx(options={},entry=beginCurrentDeadline()){
 const admitted=profiles.flatMap(profile=>profile.documents.map(p=>[p.url,p.kind]))
 const io=createCurrentReader(options,admitted,{maxReads:14,entry});let completionReady=false,selected
 try{
  const acquire=async()=>{
   const originals=[];let intakeForm
   const first=await io.read(HOME),profile=profiles.find(value=>value.documents[0].sha256===first.sha256)
   need(profile&&(!selected||selected===profile),'current complete publisher/programme/style profile changed')
   selected=profile
   for(const [index,p]of selected.documents.entries()){
    const page=index===0?first:await io.read(p.url);need(page.sha256===p.sha256,'current complete publisher/programme/style profile changed')
    if(index<2){const doc=publisher(page.text,index);if(index===1)intakeForm=intake(doc)}
    originals.push({url:p.url,body:page.text})
   }
   return {originals,intakeForms:[intakeForm]}
  }
  const opening=await acquire(),closing=await acquire()
  need(isDeepStrictEqual(opening,closing),'whole current publisher/programme/style/intake closing changed');io.check()
  let jobs=attachInventoryEvidence([],{status:'discovery-only',surface:CAREERS,firstParty:true,listingComplete:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,lifecycleCleanupAllowed:false,verifiedAt:new Date().toISOString(),reason:'Current general resume intake is a hiring observation; '+holds.join('; ')})
  jobs=attachSourceObservationEvidence(jobs,{source:'intellectyx',recordKind:'hiring-signals',observedRecordCount:1,observedVacancyCount:0,sourceScopeComplete:false})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{source:'intellectyx',recordKind:'hiring-signals',observedRecordCount:1,observedVacancyCount:0,sourceScopeComplete:false,lifecycleCleanupAllowed:false,companyGlobalTotal:null,companyIndiaTotal:null,fullNativeClosingEqual:true,intakeForms:opening.intakeForms,unqualifiedWholeProgrammeDependencyClosure:true,originalModels:{opening,closing},holds,acquisition:io.stats()},configurable:true})
  io.check();completionReady=true;return jobs
 }finally{io.close({checkCompletion:completionReady})}
}
export {beginCurrentDeadline}
