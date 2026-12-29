import {isDeepStrictEqual} from 'node:util'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,beginCurrentDeadline,need} from './currentRead20261219.js'
import previousProfile from './currentProfile20261219.json' with {type:'json'}
import currentPublisher from './currentProfile20261229.json' with {type:'json'}
export {beginCurrentDeadline} from './currentRead20261219.js'
const SOURCE='innovaldigitalsolutions',all=n=>[n,...n.children.filter(c=>typeof c!=='string').flatMap(all)]
const one=(nodes,label)=>{need(nodes.length===1,'missing or ambiguous '+label);return nodes[0]}
const profiles = [previousProfile, { ...previousProfile, ...currentPublisher }]
const admitted = [...new Map(profiles.flatMap(profile => profile.documents.map(document => [document.url, document.kind])))]

export async function dispatchCurrentInnoval(options,entry,legacy){
 let caller;const captured=new Map()
 try{
  caller=options.signal;captured.set('signal',caller);caller?.throwIfAborted()
  for(const key of['fetchImpl','fetchPage','fetchText','fetchJson','fetchBrowserText','fetchBrowserJson','fetchProtocolTolerantText','probeUrl']){captured.set(key,options[key]);caller?.throwIfAborted()}
 }catch(error){caller?.throwIfAborted();throw error}
 const strict=captured.get('fetchImpl'),hasLegacy=[...captured].some(([key,value])=>key!=='signal'&&key!=='fetchImpl'&&value!=null&&value!==false)
 if(strict!=null&&hasLegacy)throw Object.assign(new TypeError('Innoval cannot mix fetchImpl with legacy callbacks'),{abortRetries:true,failureKind:'parser_or_contract_error',sourceScopeComplete:false,lifecycleCleanupAllowed:false})
 if(strict!=null&&typeof strict!=='function')throw TypeError('Innoval fetchImpl must be a function')
 const snapshot=new Proxy(Object.create(null),{get:(_,key)=>captured.has(key)?captured.get(key):Reflect.get(options,key,options)})
 return typeof captured.get('fetchPage')==='function'?legacy(snapshot):runCurrentInnoval(snapshot,entry)
}

function readDocument(html,kind,profile){
 const doc=readNativeDocument(html,{sourceRanges:true}),root=one(doc.nodes(n=>n.tag==='root'),'document'),nodes=all(root)
 need(!nodes.some(n=>n.tag==='base'),'unreviewed document base')
 const titles=doc.nodes(n=>n.tag==='title').map(n=>n.raw)
 if(kind==='company'){
  const canonical=doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical').map(n=>n.attrs),brand=doc.nodes(n=>n.tag==='meta'&&n.attrs.property==='og:site_name').map(n=>n.attrs)
  need(isDeepStrictEqual(titles,profile.corporate.title)&&isDeepStrictEqual(canonical,profile.corporate.canonical)&&isDeepStrictEqual(brand,profile.corporate.brand),'current corporate identity changed')
  need(doc.nodes(n=>n.tag==='a'&&n.attrs.href==='/company/?tab=careers').length>0,'current careers navigation changed')
  return {title:titles,canonical,brand,literalClientHandoff:profile.literalHandoff,declared:profile.declared,renderingQualified:false}
 }
 need(isDeepStrictEqual(titles,profile.native.title),'native portal identity changed')
 const brandImages=nodes.filter(n=>n.tag==='img'&&n.attrs.alt==='Innoval Digital Solutions').map(n=>n.attrs);need(isDeepStrictEqual(brandImages,profile.native.brandImages),'native employer imagery changed')
 const section=one(nodes.filter(n=>n.attrs.id==='x-section-3'),'Hot Jobs section'),list=one(all(section).filter(n=>n.attrs.id==='job-openings'),'owned job opening container')
 need(doc.text(section).includes('Hot Jobs')&&list.children.every(c=>typeof c==='string'&&!c.trim()),'current native empty observation changed; no inferred zero or fallback')
 need(!nodes.some(n=>(n.attrs.class??'').split(/\s+/).includes('job-list-item')||n.tag==='input'&&n.attrs.name==='id_job'||n.tag==='a'&&/viewDetails\d+\.html/i.test(n.attrs.href??'')),'native role membership outside empty section changed')
 return {title:titles,brandImages,section:{attrs:section.attrs,raw:html.slice(section.sourceStart,section.sourceEnd)},listing:{attrs:list.attrs,raw:html.slice(list.sourceStart,list.sourceEnd)},observedRecords:[],authoritativeEmptyDeclaration:false,reportedTotal:null,programmes:profile.native.programmes,stylesheets:profile.native.stylesheets,inlineStyles:profile.native.inlineStyles,renderingQualified:false}
}

export async function runCurrentInnoval(options={},entry=beginCurrentDeadline()){
 const io=createCurrentReader(options,admitted,{maxReads:38,entry})
 let completionReady=false, profile
 const audit={source:SOURCE,recordKind:'vacancy-rows',sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,productionWrites:false,publisherProgramsExecuted:false,wholeBrowserProgrammeDependencyQualified:false,holds:previousProfile.permanentHolds,opening:null,closing:null,heldRecords:[],foreignRecords:[]}
 try{
  const acquire=async phase=>{
   const cohort={originals:[],company:null,native:null};audit[phase]=cohort
   const read = async ({ url, kind }) => {
    const page = await io.read(url)
    cohort.originals.push({ url, kind, body: page.text, sha256: page.sha256 })
    return page
   }
   const company = await read(previousProfile.documents[0])
   profile ??= profiles.find(candidate => candidate.documents[0].sha256 === company.sha256)
   need(profile?.documents[0].sha256 === company.sha256, 'whole current declared html context changed: ' + previousProfile.companyPage)
   cohort.company = readDocument(company.text, 'company', profile)
   for(const document of profile.documents.slice(1)){
    const page = await read(document)
    need(page.sha256===document.sha256,'whole current declared '+document.kind+' context changed: '+document.url)
    if(document.url===profile.portal)cohort.native=readDocument(page.text,'native',profile)
    io.check()
   }
   return cohort
  }
  const opening=await acquire('opening'),closing=await acquire('closing')
  need(isDeepStrictEqual(opening,closing),'complete original and parsed opening/closing observation changed')
  io.check();const observedAt=new Date().toISOString()
  Object.assign(audit,{observedRecordCount:0,observedVacancyCount:0,qualifiedIndiaRecords:0,fullNativeModelClosingEqual:true,closingComparisonScope:'exact complete acquired originals and parsed finite empty observation; unacquired browser dependencies and company inventory unknown',acquisition:io.stats()})
  let jobs=attachInventoryEvidence([],{status:'discovery-only',surface:profile.portal,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:observedAt,reason:profile.permanentHolds.join('; ')})
  jobs=attachSourceObservationEvidence(jobs,{source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:0,observedVacancyCount:0,sourceScopeComplete:false})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});io.check();completionReady=true;return jobs
 }catch(error){
  if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,acquisition:io.stats()},configurable:true})
  throw error
 }finally{io.close({checkCompletion:completionReady})}
}
