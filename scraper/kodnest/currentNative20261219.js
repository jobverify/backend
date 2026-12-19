import {readFileSync} from 'node:fs'
import {isDeepStrictEqual as same} from 'node:util'
import {readNativeDocument,activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,need,sha} from './currentRead20261219.js'
const profile=JSON.parse(readFileSync(new URL('./reviewedCurrent20261219.json',import.meta.url))),clone=value=>structuredClone(value)
const one=(items,label)=>{need(items.length===1,'missing or ambiguous '+label);return items[0]}
function document(text,index){
 const selected=profile.documents[index],doc=readNativeDocument(text,{sourceRanges:true}),root=one(doc.nodes(node=>node.tag==='root'),'document root'),parents=new Map(),all=[]
 const visit=(node,parent)=>{parents.set(node,parent);all.push(node);for(const child of node.children)if(typeof child!=='string')visit(child,node)};visit(root,null)
 const chain=node=>{const rows=[];while(node){rows.unshift({tag:node.tag,attrs:node.attrs});node=parents.get(node)}return rows}
 need(!all.some(node=>node.tag==='base'||node.tag==='meta'&&node.attrs['http-equiv']?.toLowerCase()==='refresh'),'unreviewed document base or refresh')
 const head=activeHead(text),metas=head.metas.filter(item=>['description','author','twitter:site'].includes(item.name)||item.property==='og:site_name')
 need(same(head.titles,selected.titles)&&same(metas,selected.metas),'current publisher identity changed')
 const organization=one(doc.nodes(node=>node.tag==='script'&&node.attrs.type==='application/ld+json'),'publisher organization')
 need(organization.raw===selected.organizationRaw,'current publisher organization changed')
 const application=one(doc.nodes(node=>node.attrs.id==='root'),'application root')
 need(same(application.attrs,selected.root.attrs)&&same(chain(application),selected.root.ancestry),'application root context changed')
 const script=one(doc.nodes(node=>node.tag==='script'&&!node.attrs.src&&!node.attrs.type),'publisher bootstrap')
 need(same(script.attrs,selected.bootstrap.attrs)&&same(chain(script),selected.bootstrap.ancestry),'publisher bootstrap context changed')
 need(Buffer.byteLength(script.raw)===selected.bootstrap.bytes&&sha(script.raw)===selected.bootstrap.sha256,'whole publisher bootstrap changed')
 return{url:selected.url,titles:head.titles,metas,organizationRaw:organization.raw,root:{attrs:application.attrs,ancestry:chain(application)},bootstrap:{attrs:script.attrs,ancestry:chain(script),originalSource:script.raw,bodySHA256:sha(script.raw),literalModulePath:selected.bootstrap.literalModulePath},browserBehaviorQualified:false}
}
function programme(page){
 need(page.raw.length===profile.programme.bytes&&page.receipt.sha256===profile.programme.sha256,'whole declared employer-route programme changed')
 const owners=profile.programme.owners.map(owner=>{const source=page.text.slice(owner.start,owner.end);need(source===owner.source,'complete retirement source owner changed');return{...owner,source}})
 return{url:profile.programme.url,originalSource:page.text,bodySHA256:page.receipt.sha256,owners,retiredRoot:clone(profile.programme.retiredRoot),retiredPrefix:clone(profile.programme.retiredPrefix),unqualifiedImports:clone(profile.programme.imports),browserBehaviorQualified:false}
}
export async function runCurrentKodNest(context){
 const{options,caller}=context
 need(!options.fetchPage&&!options.fetchText&&!options.fetchBrowserText&&!options.fetchProtocolTolerantText&&!options.probeUrl&&!options.fetchJson,'current route requires full Response receipts; mixed/text-only hooks unsupported')
 need(options.fetchImpl===undefined||typeof options.fetchImpl==='function','full Response transport required')
 for(const key of ['onAudit','onNativeAudit','onRecords'])need(options[key]==null||typeof options[key]==='function','invalid '+key+' observer')
 need(options.onAudit==null||options.onNativeAudit==null,'ambiguous audit observer')
 const allowed=new Set([profile.redirect.url,...profile.documents.map(item=>item.url),profile.programme.url]),reader=createCurrentReader(context,allowed)
 const audit={source:'kodnest',startedAt:new Date().toISOString(),recordKind:'mixed',sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,sourceBrowserPublicationComplete:false,sourceApplicationQualificationComplete:false,lifecycleCleanupAllowed:false,publisherProgrammesExecuted:false,protectedCarrierValuesInterpreted:false,studentJobBoardSubstituted:false,sourceEvidenceScope:profile.scope,rawPages:reader.receipts,observations:[],limits:clone(reader.limits)}
 let success=false
 try{
  reader.check();let observedAt
  try{observedAt=typeof options.now==='function'?options.now():options.now??new Date().toISOString()}finally{reader.check()}
  need(typeof observedAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(observedAt)&&new Date(observedAt).toISOString()===observedAt,'invalid observation clock')
  const acquire=async()=>{
   await reader.read(profile.redirect.url,'redirect',{redirectTo:profile.redirect.location});reader.check()
   const home=await reader.read(profile.documents[0].url,'corporate');reader.check();const homepage=document(home.text,0);reader.check()
   const asset=await reader.read(profile.programme.url,'program');reader.check();const model=programme(asset);reader.check()
   const career=await reader.read(profile.documents[1].url,'html');reader.check();const careerPage=document(career.text,1);reader.check()
   return{documents:[homepage,careerPage],programme:model}
  }
  audit.opening=await acquire();reader.beginClosing();audit.closing=await acquire();need(same(audit.opening,audit.closing),'complete selected opening/closing publication changed')
  audit.observations=[{observationID:'published-employer-route-retirement-map',kind:'programme-route-data',country:null,qualified:false,sourceNativeRecord:{retiredRoot:clone(profile.programme.retiredRoot),retiredPrefix:clone(profile.programme.retiredPrefix)},reason:'programme-retirement-data-is-not-company-vacancy-inventory-or-qualified-browser-behavior'}]
  audit.observedRecordCount=1;audit.observedVacancyCount=0;audit.qualifiedRecordCount=0;audit.heldRecordCount=1;audit.verifiedAt=observedAt;audit.completedAt=new Date().toISOString();reader.check()
  const observer=options.onAudit??options.onNativeAudit
  if(observer)await reader.wait(()=>observer(clone(audit)))
  if(options.onRecords)await reader.wait(()=>options.onRecords(clone(audit.observations)))
  reader.check();const jobs=attachSourceObservationEvidence([],audit);Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:profile.documents[1].url,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:4,reportedTotal:null,indiaFacetCount:null,verifiedAt:observedAt,reason:'Current publisher programme retains employer-route retirement mapping data; student jobs are not employer vacancies. Company inventory, browser behavior and application scope remain unqualified.'})
  reader.check();success=true;return jobs
 }catch(error){caller?.throwIfAborted();if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:audit,configurable:true});throw error}
 finally{reader.close(success)}
}
