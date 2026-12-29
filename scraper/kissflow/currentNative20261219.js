import {isDeepStrictEqual} from 'node:util'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {beginCurrentDeadline,createCurrentReader,need,sha} from './currentRead20261219.js'
import {currentDocumentContext} from './currentContext20261219.js'
import profile from './currentProfile20261219.json' with {type:'json'}
export {beginCurrentDeadline} from './currentRead20261219.js'
const SOURCE='kissflow'
const all=node=>[node,...node.children.filter(child=>typeof child!=='string').flatMap(all)]
const cls=(node,name)=>(node.attrs.class??'').split(/\s+/).includes(name)
const one=(nodes,label)=>{need(nodes.length===1,'missing or ambiguous '+label);return nodes[0]}

export async function dispatchCurrentKissflow(options,entry,legacy){
 let caller
 const captured=new Map()
 try{
  caller=options.signal;captured.set('signal',caller);caller?.throwIfAborted()
  for(const key of['fetchImpl','fetchText','fetchPage','fetchJson','fetchBrowserText','fetchBrowserJson','fetchProtocolTolerantText','probeUrl']){captured.set(key,options[key]);caller?.throwIfAborted()}
  const strict=captured.get('fetchImpl'),hasLegacy=[...captured].some(([key,value])=>key!=='signal'&&key!=='fetchImpl'&&value!=null)
  if(strict!=null&&hasLegacy)throw Object.assign(new TypeError('Kissflow cannot mix fetchImpl with legacy callbacks'),{abortRetries:true,failureKind:'parser_or_contract_error',sourceScopeComplete:false,lifecycleCleanupAllowed:false})
  if(strict!=null&&typeof strict!=='function')throw TypeError('Kissflow fetchImpl must be a function')
  const historical=captured.get('fetchText')
  if(historical!=null&&typeof historical!=='function')throw TypeError('Kissflow explicit legacy fetchText must be a function')
  const snapshot=new Proxy(Object.create(null),{get:(_,key)=>captured.has(key)?captured.get(key):Reflect.get(options,key,options)})
  return typeof historical==='function'?await legacy(snapshot):await runCurrentKissflow(snapshot,entry)
 }catch(error){caller?.throwIfAborted();throw error}
}

export function describeCurrentDocument(html,index){
 const doc=readNativeDocument(html,{sourceRanges:true}),nodes=all(one(doc.nodes(node=>node.tag==='root'),'document'))
 need(!nodes.some(node=>node.tag==='base'),'unreviewed document base')
 const model={head:activeHead(html),canonical:doc.nodes(node=>node.tag==='link'&&node.attrs.rel==='canonical').map(node=>node.attrs),programmes:nodes.filter(node=>node.tag==='script').map(node=>({attrs:node.attrs,source:node.raw??'',start:node.sourceStart,end:node.sourceEnd})),styles:nodes.filter(node=>node.tag==='style'||node.tag==='link'&&node.attrs.rel==='stylesheet').map(node=>({tag:node.tag,attrs:node.attrs,source:node.raw??'',start:node.sourceStart,...(node.sourceEnd===undefined?{}:{end:node.sourceEnd})})),wholeBrowserAuthority:false}
 if(index===0){
  const container=one(nodes.filter(node=>node.attrs.id==='hs_cos_wrapper_widget_1668069367515'),'listing container')
  model.listing={attrs:container.attrs,raw:html.slice(container.sourceStart,container.sourceEnd)}
  model.records=all(container).filter(node=>node.tag==='a'&&cls(node,'career-in-row')).map(node=>({nativeIdentityKind:'declared-role-url',sourceURL:node.attrs.href,title:doc.text(one(all(node).filter(child=>child.tag==='h6'),'card title')),experience:doc.text(one(all(node).filter(child=>child.tag==='p'),'card experience')),attrs:node.attrs,raw:html.slice(node.sourceStart,node.sourceEnd)}))
 }else{
  const section=one(nodes.filter(node=>node.tag==='section'&&cls(node,'career-single-row')),'role section'),sectionNodes=all(section)
  const title=one(sectionNodes.filter(node=>node.tag==='h1'&&cls(node,'job-title')),'role title'),location=one(sectionNodes.filter(node=>cls(node,'job-location')),'role location'),experience=one(sectionNodes.filter(node=>cls(node,'job-experience')),'role experience')
  const criteria=one(sectionNodes.filter(node=>node.tag==='div'&&cls(node,'mt-56')&&all(node).includes(title)),'complete authored criteria container')
  model.role={nativeIdentityKind:'declared-role-url',sourceURL:profile.documents[index].url,title:doc.text(title),rawLocation:doc.text(location),experience:doc.text(experience),country:null,sourceCountryInferredFromCity:false,criteriaContext:{attrs:criteria.attrs,raw:html.slice(criteria.sourceStart,criteria.sourceEnd),authoredText:doc.text(criteria)},wholeRoleContext:{attrs:section.attrs,raw:html.slice(section.sourceStart,section.sourceEnd)},sourceDetailComplete:false,renderedCriteriaQualified:false}
 }
 return model
}

function readDocument(html,index,context){
 const model = describeCurrentDocument(html,index)
 const comparison={...model,programmes:model.programmes.map(programme=>programme.start===context.programmeStart?{...programme,source:context.canonicalProgramme}:programme)}
 const matches = context.reviewedModelSHA256
  ? sha(JSON.stringify(comparison)) === context.reviewedModelSHA256
  : isDeepStrictEqual(comparison,profile.documents[index].model)
 need(matches,'complete current native model changed')
 return {...model,publisherTelemetry:context.publisherTelemetry,contextSHA256:context.contextSHA256}
}

export async function runCurrentKissflow(options={},entry=beginCurrentDeadline()){
 const io=createCurrentReader(options,profile.documents.map(document=>[document.url,document.kind]),{maxReads:6,entry})
 let completionReady=false
 const audit={source:SOURCE,recordKind:'vacancy-rows',sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,productionWrites:false,publisherProgramsExecuted:false,wholeBrowserProgrammeDependencyQualified:false,fullBrowserDocumentEquivalent:false,retainedUnqualifiedPublisherDataPaths:['hsVars.render_id','hsVars.ticks'],holds:profile.permanentHolds,opening:null,closing:null,heldRecords:[],foreignRecords:[]}
 try{
  const acquire=async phase=>{
   const cohort={originals:[],models:[]};audit[phase]=cohort
   for(const[index,document]of profile.documents.entries()){
    const page=await io.read(document.url)
    cohort.originals.push({url:document.url,body:page.text,sha256:page.sha256})
    const context=currentDocumentContext(page.text,index)
    if(index)need(cohort.models[0].records[index-1]?.sourceURL===document.url,'detail URL no longer belongs to current listing')
    cohort.models.push(readDocument(page.text,index,context));io.check()
   }
   return cohort
  }
  const opening=await acquire('opening'),closing=await acquire('closing')
  const compared=cohort=>cohort.models.map(model=>({contextSHA256:model.contextSHA256,records:model.records,role:model.role}))
  need(isDeepStrictEqual(compared(opening),compared(closing)),'complete observed role and scoped publisher context changed')
  audit.heldRecords=opening.models.slice(1).map((model,index)=>({...model.role,nativeListingRecord:opening.models[0].records[index],reasons:[...profile.permanentHolds]}))
  Object.assign(audit,{observedRecordCount:audit.heldRecords.length,observedVacancyCount:audit.heldRecords.length,qualifiedIndiaRecords:0,fullNativeModelClosingEqual:isDeepStrictEqual(opening,closing),fullObservedRoleAndContextClosingEqual:true,closingComparisonScope:'complete observed role/criteria and whole document context except two finite unused hsVars telemetry literals; all original telemetry values and bytes retained, full browser document equivalence/external dependencies/company inventory unqualified',acquisition:io.stats()})
  io.check();const observedAt=new Date().toISOString()
  let jobs=attachInventoryEvidence([],{status:'coverage-gap',surface:profile.careersURL,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:observedAt,reason:profile.permanentHolds.join('; ')})
  jobs=attachSourceObservationEvidence(jobs,{source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:audit.observedRecordCount,observedVacancyCount:audit.observedVacancyCount,sourceScopeComplete:false})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});io.check();completionReady=true;return jobs
 }catch(error){
  if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,acquisition:io.stats()},configurable:true})
  throw error
 }finally{io.close({checkCompletion:completionReady})}
}
