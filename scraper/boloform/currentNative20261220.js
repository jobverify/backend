import {normalizeInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {beginCurrentDeadline,checkCurrentEntry,createCurrentReader} from './currentRead20261219.js'
const HOME='https://www.boloform.se/'
export async function runCurrentBoloform(options={},defaults={}){
 const entry=beginCurrentDeadline();let caller,sourceMs=30000,io,physicalFailure=false,page
 const audit={source:'boloform',configuredEntry:HOME,originalHomepageHTML:null,retainedResponses:[],companyGlobalTotal:null,companyIndiaTotal:null,rawVacancyRecords:null,qualifiedIndiaJobs:null,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,firstParty:false,browserActivationVerified:false,programmesExecuted:false,applicationEndpointFetched:false,applicationsSubmitted:false,qualificationHold:'Configured-domain transport observations only. Exact current employer, recruiting handoff, native vacancies, workplace countries, earliest dates, full criteria and application remain unqualified; no company-zero or cleanup authority.'}
 const check=()=>checkCurrentEntry(entry,sourceMs,caller)
 const gap=cause=>{
  const stats=io?.stats()??{requests:0,receipts:[]},last=stats.receipts.at(-1),status=physicalFailure?last?.status:undefined,identityMismatch=typeof last?.finalURL==='string'&&last.finalURL!==HOME,timedOut=cause?.name==='TimeoutError'
  const retainedResponses=stats.receipts.map(r=>({url:r.requestedURL,finalUrl:r.finalURL,status:r.status,headers:r.headers,bodyUnread:!r.bodyComplete,capturedAt:r.completedAt??r.requestedAt,...(page?{body:page.text,bodyBase64:page.bodyBase64,bodySHA256:page.sha256}: {})}))
  Object.assign(audit,stats,{retainedResponses});const reason=page?'Configured source newly accessible; exact employer and native recruitment review required':timedOut?'Aggregate source fetch/body deadline exceeded':'Native employer transport or inventory unavailable',error=Object.assign(new Error('Boloform coverage gap: '+reason+(status!==undefined?'; HTTP '+status+' for '+HOME+'; final URL '+last.finalURL:''),{cause}),{code:'BOLOFORM_COVERAGE_GAP',source:'boloform',partial:true,softFailure:!identityMismatch,abortRetries:true,sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,retainedResponses,failureKind:identityMismatch?'parser_or_contract_error':[401,403,429].includes(status)?'blocked_or_access_denied':timedOut?'network_or_timeout':'source_inventory_unavailable',inventoryEvidence:normalizeInventoryEvidence({status:'coverage-gap',surface:HOME,firstParty:false,listingComplete:false,pagesFetched:stats.requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason})})
  if(timedOut)error.name='TimeoutError';if(status!==undefined)Object.assign(error,{status,httpStatus:status,requestUrl:HOME,requestedUrl:HOME,finalUrl:last.finalURL,responseUrl:last.finalURL});Object.defineProperty(error,'nativeCollectionEvidence',{value:audit,configurable:true});caller?.throwIfAborted();return error
 }
 try{
  caller=options.signal;if(caller===undefined&&options!==defaults&&!Object.hasOwn(options,'signal'))caller=defaults.signal;check()
  const read=key=>{check();try{let value=options[key];check();if(value===undefined&&options!==defaults&&!Object.hasOwn(options,key)){check();value=defaults[key];check()}return value}finally{caller?.throwIfAborted()}}
  const timeout=read('timeoutMs')??30000;if(!Number.isSafeInteger(timeout)||timeout<1||timeout>60000)throw RangeError('Invalid aggregate request budget');sourceMs=timeout;check()
  const supplied=read('fetchImpl'),fetchImpl=supplied===undefined?globalThis.fetch:supplied;check();if(typeof fetchImpl!=='function')throw TypeError('Invalid original Response transport')
  io=createCurrentReader({signal:caller,sourceTimeoutMs:sourceMs,requestTimeoutMs:Math.min(sourceMs,10000),requestIntervalMs:1100,fetchImpl},[[HOME,'html']],{entry,maxReads:1})
  page=await io.read(HOME);audit.originalHomepageHTML=page.text;check();io.check()
  throw Error('Newly accessible original employer publication remains unreviewed')
 }catch(original){caller?.throwIfAborted();physicalFailure=io?.isObservedHTTPError(original)??false;let cause=original;if(!physicalFailure)try{check();io?.check()}catch(expired){cause=expired}throw gap(cause)}
 finally{closeOwned(io,!physicalFailure,caller,gap)}
}
function closeOwned(io,checkCompletion,caller,gap){try{io?.close({checkCompletion})}catch(error){caller?.throwIfAborted();throw gap(error)}finally{caller?.throwIfAborted()}}
