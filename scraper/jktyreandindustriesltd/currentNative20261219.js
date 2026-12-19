import {readFileSync} from 'node:fs'
import {isDeepStrictEqual as same} from 'node:util'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readLiteralFlightRecords} from '../../scraper-support/utils/kulaFlight.js'
import {readLiteralModel} from '../../scraper-support/native-sources/literalModel.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,need} from './currentRead20261219.js'
const profile=JSON.parse(readFileSync(new URL('./reviewedNative20261219.json',import.meta.url)))
const SOURCE='jktyreandindustriesltd',clone=value=>structuredClone(value)
const one=(items,label)=>{need(items.length===1,'missing or ambiguous '+label);return items[0]}
const objectKeys=(object,keys)=>object&&typeof object==='object'&&!Array.isArray(object)&&same(Object.keys(object).sort(),[...keys].sort())
const strictModel=record=>{need(record?.kind==='model'&&typeof record.raw==='string','native literal record missing');const parsed=readLiteralModel(record.raw);need(parsed.validJSON,'ambiguous native literal model');return clone(parsed.value)}

function readPublication(html,index){
 const doc=readNativeDocument(html,{sourceRanges:true}),root=one(doc.nodes(node=>node.tag==='root'),'document root'),parents=new Map(),all=[]
 const visit=(node,parent)=>{parents.set(node,parent);all.push(node);for(const child of node.children)if(typeof child!=='string')visit(child,node)}
 visit(root,null)
 need(!all.some(node=>node.tag==='base'),'unreviewed document base')
 const chain=node=>{const items=[];while(node){items.unshift(node);node=parents.get(node)}return items}
 const context=node=>chain(node).every(item=>!item.inert&&!Object.keys(item.attrs).some(key=>/^on/i.test(key)))
 const selected=profile.documents[index],titles=doc.nodes(node=>node.tag==='title'&&node.sourceNamespace==='html').map(node=>node.raw)
 const canonical=doc.nodes(node=>node.tag==='link'&&node.attrs.rel==='canonical').map(node=>node.attrs)
 const headings=doc.nodes(node=>node.tag==='h1').map(node=>({attrs:node.attrs,text:doc.text(node)}))
 const scriptDeclarations=doc.nodes(node=>node.tag==='script'&&node.attrs.src).map(node=>node.attrs)
 need(same(titles,selected.title)&&same(canonical,selected.canonical)&&same(headings,selected.headings),'current native document identity changed')
 need(same(scriptDeclarations,selected.scriptDeclarations),'current native programme declarations changed')
 const href=index===0?'/career':'/career/jobs',labels=index===0?['CAREERS']:['CURRENT OPENINGS','EXPLORE JOBS']
 const handoffs=doc.nodes(node=>node.tag==='a'&&node.attrs.href===href&&labels.includes(doc.text(node)))
 need(handoffs.length>0&&handoffs.every(context),'unqualified first-party careers/jobs handoff')
 need(doc.nodes(node=>node.tag==='h1').every(context),'unqualified native heading context')
 const result={url:selected.url,titles,canonical,headings,scriptDeclarations,declaredHandoffs:handoffs.map(node=>({attrs:node.attrs,text:doc.text(node)})),scope:'Selected public document facts; complete browser context unqualified.'}
 if(index!==2)return result
 const heading=one(doc.nodes(node=>node.tag==='h2'&&doc.text(node)==='No Jobs Found'),'native empty heading')
 need(context(heading),'unqualified native empty publication context')
 let section=heading;while(section&&section.tag!=='section')section=parents.get(section)
 need(section,'native empty section missing');const page=parents.get(section)
 const rawEmptySection=html.slice(section.sourceStart,section.sourceEnd),rawPageContainer=html.slice(page.sourceStart,page.sourceEnd)
 const emptyHeadingParents=chain(parents.get(heading)).map(node=>({tag:node.tag,attrs:node.attrs}))
 need(same(emptyHeadingParents,profile.emptyPublication.emptyHeadingParents)&&rawEmptySection===profile.emptyPublication.rawEmptySection
  &&rawPageContainer===profile.emptyPublication.rawPageContainer,'entire selected native empty DOM publication changed')
 const frames=doc.nodes(node=>node.tag==='script'&&!node.attrs.src&&node.raw?.trim().startsWith('self.__next_f.push('))
 need(frames.length>0&&frames.every(context),'native literal frame context changed')
 const records=readLiteralFlightRecords(frames.map(node=>'<script>'+node.raw+'</script>').join(''))
 const rootModel=strictModel(records?.get('0')),model=strictModel(records?.get(profile.emptyPublication.modelRecordID))
 need(same(rootModel.c,profile.emptyPublication.rootRoute),'native unfiltered route changed')
 for(const path of profile.emptyPublication.incomingPageReferences){let value=strictModel(records.get(path[0]));for(const key of path.slice(1))value=value?.[key];need(value==='$L12'||value==='$12','native page reference changed')}
 need(same(model,profile.emptyPublication.model),'complete selected native empty Flight model changed')
 const imports=profile.emptyPublication.imports.map(item=>{need(records.get(item.id)?.raw===item.raw,'native page import declaration changed');return clone(item)})
 need(!all.some(node=>node.tag==='a'&&/^\/career\/(?:jobs?\/|apply(?:\/|$))/i.test(node.attrs.href??'')&&!/^\/career\/jobs\/?\?/i.test(node.attrs.href)),'unreviewed role/application route beside native empty publication')
 for(const node of doc.nodes(item=>item.tag==='script'&&item.attrs.type==='application/ld+json')){
  const parsed=readLiteralModel(node.raw);need(parsed.validJSON,'ambiguous native structured-data model')
  const pending=[parsed.value]
  while(pending.length){const value=pending.pop();if(value&&typeof value==='object'){need(!(value['@type']==='JobPosting'||Array.isArray(value['@type'])&&value['@type'].includes('JobPosting')),'job posting contradicts native empty publication');pending.push(...Object.values(value).filter(item=>item&&typeof item==='object'))}}
 }
 const search=model[3]?.children?.[0]?.[3]?.children?.[3]?.children?.[1]?.[3]?.children?.[1]?.[3]
 need(objectKeys(search,['departments','locations','searchParam','popular_searches','popular_locations'])&&same(search.searchParam,{}),'native unfiltered search publication changed')
 need(Array.isArray(search.departments)&&search.departments.length===4,'native department membership changed')
 return{...result,rawPageContainer,rawEmptySection,emptyHeadingParents,model,imports,rootRoute:clone(rootModel.c),search:clone(search),publishedEmptyState:true,
  authoritativeCompanyEmpty:false,observedNativeJobRows:[],scope:profile.emptyPublication.scope}
}

export async function runCurrentJkTyre(context){
 const {options,caller}=context
 need(!options.fetchPage&&!options.fetchText&&!options.fetchBrowserText&&!options.fetchProtocolTolerantText&&!options.probeUrl&&!options.fetchJson,'current route requires full Response receipts; mixed/text-only hooks unsupported')
 need(options.fetchImpl===undefined||typeof options.fetchImpl==='function','full Response transport required')
 need(options.onAudit===undefined||typeof options.onAudit==='function','invalid audit observer')
 need(options.onRecords===undefined||typeof options.onRecords==='function','invalid record observer')
 const reader=createCurrentReader(context,new Set([...profile.documents.map(item=>item.url),profile.jobsProgramme.url]))
 const audit={source:SOURCE,startedAt:new Date().toISOString(),recordKind:'departments',sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,
  authoritativeCompanyEmpty:false,sourceBrowserPublicationComplete:false,sourceApplicationQualificationComplete:false,lifecycleCleanupAllowed:false,
  sourceEvidenceScope:'public-empty-state-and-department-filter-data-only',publisherProgrammesExecuted:false,rawPages:reader.receipts,observations:[],observedRecordCount:0,observedVacancyCount:0,limits:clone(reader.limits)}
 let success=false
 try{
  reader.check();let observedAt
  try{observedAt=typeof options.now==='function'?options.now():options.now??new Date().toISOString()}finally{reader.check()}
  need(typeof observedAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(observedAt)&&new Date(observedAt).toISOString()===observedAt,'invalid observation clock')
  const acquire=async()=>{
   const documents=[]
   for(const[index,item]of profile.documents.entries()){
    const page=await reader.read(item.url,index===0?'corporate':'html');reader.check();documents.push(readPublication(page.text,index));reader.check()
   }
   const programme=await reader.read(profile.jobsProgramme.url,'program');reader.check()
   need(programme.receipt.bytes===profile.jobsProgramme.bytes&&programme.receipt.sha256===profile.jobsProgramme.sha256,'whole declared current jobs programme changed')
   return{documents,programme:{url:profile.jobsProgramme.url,bytes:programme.receipt.bytes,sha256:programme.receipt.sha256}}
  }
  audit.opening=await acquire();reader.beginClosing();audit.closing=await acquire()
  need(same(audit.opening,audit.closing),'opening/closing complete selected public publication changed')
  audit.observations=audit.opening.documents[2].search.departments.map(item=>({id:String(item.id),department:item.attributes.department,sourceNativeRecord:clone(item),qualified:false,reason:'department-filter-option-not-a-vacancy'}))
  audit.observedRecordCount=audit.observations.length;audit.qualifiedRecordCount=0;audit.heldRecordCount=audit.observations.length
  audit.verifiedAt=observedAt;audit.completedAt=new Date().toISOString();reader.check()
  if(options.onAudit)await reader.wait(()=>options.onAudit(clone(audit)))
  if(options.onRecords)await reader.wait(()=>options.onRecords(clone(audit.observations)))
  reader.check();const jobs=attachSourceObservationEvidence([],audit)
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:profile.documents[2].url,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:2,reportedTotal:null,indiaFacetCount:null,
   verifiedAt:observedAt,reason:'Explicit public empty-state and department filter observations; complete company/browser/application inventory remains unqualified.'})
  reader.check();success=true;return jobs
 }catch(error){caller?.throwIfAborted();if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:audit,configurable:true});throw error}
 finally{reader.close(success)}
}
