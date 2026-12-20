import{isDeepStrictEqual as same}from'node:util'
import{readNativeDocument,decodeNativeEntities}from'../../scraper-support/utils/activeNativeHtml.js'
import{readVisibleNativeDocument}from'../../scraper-support/utils/visibleNativeHtml.js'
import{attachInventoryEvidence}from'../../scraper-support/utils/inventoryEvidence.js'
import{attachSourceObservationEvidence}from'../../scraper-support/utils/sourceObservationEvidence.js'
import{beginCurrentDeadline,checkCurrentEntry,createCurrentReader,need}from'./currentRead20261219.js'
import{waitCurrentValue}from'./currentAwait20261220.js'
import profile from'./currentPublication20261220.json'with{type:'json'}
const URL=profile.configuredURL,areas=['Marketing & BD','Finance & legal','IT','Customer success','Product','Sales','Partners','Corporate']
function publication(html){
 const d=readNativeDocument(html),titles=d.nodes(n=>n.tag==='title'),canonical=d.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'),main=d.nodes(n=>n.tag==='main')
 need(titles.length===1&&decodeNativeEntities(titles[0].raw??'')===profile.title,'current career title changed')
 need(canonical.length===1&&canonical[0].attrs.href===URL&&main.length===1,'current career canonical/main changed')
 const model={text:d.text(main[0]),headings:d.nodes(n=>/^h[1-6]$/.test(n.tag),main[0]).map(n=>({tag:n.tag,text:d.text(n)})),links:d.nodes(n=>n.tag==='a',main[0]).map(n=>({href:n.attrs.href,label:d.text(n)}))}
 need(model.text===profile.mainText&&same(model.headings,profile.mainHeadings)&&same(model.links,profile.mainLinks),'current native career information changed; vacancy/handoff scope requires review')
 const visible=readVisibleNativeDocument(html,{strict:true})
 need(visible.nodes(n=>n.tag==='h1'&&visible.text(n)==='Careers').length===1,'current native career heading is not visible')
 return{...model,genericRoleAreas:areas.map(name=>({name,nativeCountry:null,fullCriteria:null,vacancy:false,held:true})),nativeVacancyInventoryQualified:false}
}
export async function runCurrentFarEye(options={},legacy){
 const entry=beginCurrentDeadline(),captured={};let caller,sourceMs=120000,io,ready=false,physicalFailure
 const audit={source:'fareye',configuredEntry:URL,originals:[],genericRoleAreas:[],rawVacancyRecords:null,qualifiedIndiaJobs:0,companyGlobalTotal:null,companyIndiaTotal:null,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,programmesExecuted:false,browserBehaviorQualified:false,applicationEndpointFetched:false,applicationsSubmitted:false,unreadBrowserDeclarations:[],holds:['Eight generic Common roles areas are hiring information, not current vacancies','Native vacancy membership, role countries/dates/full criteria, company totals and cleanup remain unknown']}
 const check=()=>checkCurrentEntry(entry,sourceMs,caller),decorate=e=>{Object.assign(audit,io?.stats()??{requests:0,receipts:[]});if(e&&typeof e==='object'&&Object.isExtensible(e)&&!Object.hasOwn(e,'nativeCollectionEvidence'))Object.defineProperty(e,'nativeCollectionEvidence',{value:audit,configurable:true})}
 try{
  caller=options.signal;check();captured.signal=caller
  const read=key=>{check();try{const v=options[key];check();captured[key]=v;return v}finally{caller?.throwIfAborted()}}
  sourceMs=read('sourceTimeoutMs')??120000;need(Number.isSafeInteger(sourceMs)&&sourceMs>0&&sourceMs<=120000,'invalid source deadline');check()
  for(const key of['requestTimeoutMs','requestIntervalMs','fetchImpl','fetchPage','probeApi','onAudit'])read(key)
  need(captured.fetchImpl===undefined||typeof captured.fetchImpl==='function','invalid original Response transport');need(captured.onAudit===undefined||typeof captured.onAudit==='function','invalid audit observer')
  const hasLegacy=captured.fetchPage!==undefined||captured.probeApi!==undefined
  need(!(hasLegacy&&captured.fetchImpl!==undefined),'mixed current and legacy transports');need(!hasLegacy||typeof captured.fetchPage==='function'&&typeof captured.probeApi==='function','legacy diagnostics require both explicit callbacks')
  io=createCurrentReader({signal:caller,sourceTimeoutMs:sourceMs,requestTimeoutMs:captured.requestTimeoutMs,requestIntervalMs:captured.requestIntervalMs,fetchImpl:captured.fetchImpl},[[URL,'html']],{entry,maxReads:2})
  if(hasLegacy){need(typeof legacy==='function','legacy diagnostic unavailable');const wrap=fn=>(...args)=>bounded(()=>fn(...args),io).then(box=>box.value);const result=await bounded(()=>legacy({fetchPage:wrap(captured.fetchPage),probeApi:wrap(captured.probeApi)}),io);io.check();ready=true;return result.value}
  for(const phase of['opening','closing']){
   let page;try{page=await io.read(URL)}catch(e){if(io.isObservedHTTPError(e))physicalFailure=e;throw e}
   audit.originals.push({phase,...page});io.check();const model=publication(page.text);audit[phase]=model;io.check()
   const d=readNativeDocument(page.text);audit.unreadBrowserDeclarations.push(...d.nodes(n=>n.tag==='script'&&n.attrs.src||n.tag==='link'&&n.attrs.rel==='stylesheet').map(n=>({phase,tag:n.tag,attributes:{...n.attrs},fetched:false,executed:false,recruitmentAuthorityQualified:false})))
  }
  audit.openingClosingNativeInformationMatch=same(audit.opening,audit.closing);need(audit.openingClosingNativeInformationMatch,'opening/closing native career information changed');audit.genericRoleAreas=audit.opening.genericRoleAreas
  Object.assign(audit,io.stats());const jobs=[];attachSourceObservationEvidence(jobs,{source:'fareye',recordKind:'hiring-signals',observedRecordCount:8,observedVacancyCount:0,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null});Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});attachInventoryEvidence(jobs,{status:'coverage-gap',surface:URL,firstParty:true,listingComplete:false,pagesFetched:2,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason:'Current native corporate career information has eight generic function areas and no declared native vacancy handoff; role inventory/countries/dates/full criteria and company scope remain unknown; no verified zero or cleanup'})
  if(captured.onAudit)await bounded(()=>captured.onAudit(structuredClone(audit)),io);io.check();ready=true;return jobs
 }catch(original){caller?.throwIfAborted();let error=physicalFailure??original;if(!physicalFailure)try{check();io?.check()}catch(e){error=e}decorate(error);caller?.throwIfAborted();throw error}
 finally{closeOwned(io,ready||!physicalFailure,caller,decorate)}
}
function closeOwned(io,checkCompletion,caller,decorate){try{io?.close({checkCompletion})}catch(e){caller?.throwIfAborted();decorate(e);throw e}finally{caller?.throwIfAborted()}}
async function bounded(fn,io){const box=await waitCurrentValue(fn,{check:io.check,signal:io.signal});io.check();return box}
