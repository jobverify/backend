import {beginCurrentDeadline,checkCurrentEntry,createCurrentReader,need} from './currentRead20261219.js'
const HOME='https://www.koinx.com/careers',LEGACY='https://wellfound.com/company/koinx/jobs'
export const runCurrentKoinx=options=>dispatchCurrentKoinx(options??{},()=>{throw TypeError('Native entry requires original HTTP Response transport')})
export async function dispatchCurrentKoinx(options,legacy){
 const entry=beginCurrentDeadline();let caller,sourceMs=180000,io,ready=false,physicalFailure
 const snapshot={},audit={source:'koinx',recordKind:'vacancy-rows',configuredCorporateURL:HOME,historicalCareersURL:LEGACY,currentNativeHandoffQualified:false,sourceScopeComplete:false,listingComplete:false,publicInventoryComplete:false,lifecycleCleanupAllowed:false,companyGlobalTotal:null,companyIndiaTotal:null,observedRecordCount:null,observedVacancyCount:null,companyIndiaZeroProven:false,originals:[],publisherProgramsExecuted:false,applicationInteractions:0,holds:['current corporate entity/handoff unavailable or unqualified','native employer/country/criteria/inventory unavailable','browser/application/companywide scope unknown']}
 const check=()=>checkCurrentEntry(entry,sourceMs,caller)
 const decorate=value=>{audit.acquisition=io?.stats()??{requests:0,receipts:[]};if(value&&typeof value==='object'&&Object.isExtensible(value))for(const key of['nativeCollectionEvidence','recruitmentObservations'])if(!Object.hasOwn(value,key))Object.defineProperty(value,key,{value:audit,configurable:true})}
 try{
  caller=options.signal;snapshot.signal=caller;caller?.throwIfAborted()
  const read=key=>{check();const value=options[key];caller?.throwIfAborted();check();snapshot[key]=value;return value}
  sourceMs=read('sourceTimeoutMs')??180000;caller?.throwIfAborted();need(Number.isSafeInteger(sourceMs)&&sourceMs>0&&sourceMs<=180000,'invalid source budget');check()
  for(const key of['requestTimeoutMs','requestIntervalMs','fetchPage','fetchBrowserPage','fetchImpl','fetchText','fetchJson','probeUrl','fetchBrowserText','fetchBrowserJson','fetchProtocolTolerantText','onAudit','maxJobs'])read(key)
  if(snapshot.fetchImpl!=null&&typeof snapshot.fetchImpl!=='function')throw TypeError('KoinX original HTTP Response fetchImpl must be a function')
  if(snapshot.fetchPage!==undefined&&typeof snapshot.fetchPage!=='function')throw TypeError('KoinX fetchPage must be a function')
  need(snapshot.fetchPage===undefined||snapshot.fetchImpl==null,'mixed legacy and original Response transports rejected')
  need(snapshot.fetchBrowserPage===undefined||typeof snapshot.fetchBrowserPage==='function'&&typeof snapshot.fetchPage==='function','browser callback requires explicit legacy page callback')
  need(['fetchText','fetchJson','probeUrl','fetchBrowserText','fetchBrowserJson','fetchProtocolTolerantText'].every(k=>snapshot[k]==null),'metadata-free callback not supported')
  need(snapshot.maxJobs===undefined||snapshot.maxJobs===Infinity,'capped output cannot establish current inventory')
  need(snapshot.onAudit===undefined||typeof snapshot.onAudit==='function','invalid audit observer')
  io=createCurrentReader({...snapshot,sourceTimeoutMs:sourceMs,fetchPage:undefined,fetchBrowserPage:undefined},[[HOME,'html']],{entry,maxReads:1})
  if(snapshot.fetchPage){
   audit.explicitHistoricalCallbackContract=true
   const value=await bounded(()=>legacy({...snapshot,fetchBrowserPage:snapshot.fetchBrowserPage??(()=>{throw Error('Implicit publisher browser fallback disabled')})}),io);io.check();ready=true;return value
  }
  let original;try{original=await io.read(HOME)}catch(error){if(io.isObservedHTTPError(error))physicalFailure=error;throw error}
  audit.originals.push({requestedURL:HOME,kind:'html',...original});io.check()
  if(snapshot.onAudit){await bounded(()=>snapshot.onAudit(structuredClone({...audit,acquisition:io.stats()})),io);io.check()}
  need(false,'unqualified current corporate document; native handoff, inventory and complete criteria require public contract review')
 }catch(originalFailure){
  caller?.throwIfAborted();let error=physicalFailure??originalFailure
  if(!physicalFailure)try{check();io?.check()}catch(deadlineFailure){error=deadlineFailure}
  decorate(error);caller?.throwIfAborted()
  if(!physicalFailure)try{check();io?.check()}catch(deadlineFailure){error=deadlineFailure;decorate(error)}
  caller?.throwIfAborted();throw error
 }finally{closeOwned(io,ready||!physicalFailure,caller,decorate)}
}
function closeOwned(io,checkCompletion,caller,decorate){
 try{io?.close({checkCompletion})}catch(error){caller?.throwIfAborted();decorate(error);caller?.throwIfAborted();throw error}
 finally{caller?.throwIfAborted()}
}
async function bounded(fn,io){
 io.check();let abort
 try{const result=await Promise.race([Promise.resolve().then(()=>{io.check();return fn()}),new Promise((_,reject)=>{abort=()=>reject(io.signal.reason);io.signal.addEventListener('abort',abort,{once:true});if(io.signal.aborted)abort()})]);io.check();return result}
 finally{if(abort)io.signal.removeEventListener('abort',abort)}
}
