import{attachInventoryEvidence,normalizeInventoryEvidence}from'../../scraper-support/utils/inventoryEvidence.js'
import{beginCurrentDeadline,checkCurrentEntry,createCurrentReader,need}from'./currentRead20261219.js'
import{waitCurrentValue}from'./currentAwait20261220.js'
import{FANCLASH_CATALOG}from'./catalog.js'
const HOME=FANCLASH_CATALOG.homepageUrl

function parkedDomainCoverage(stats,audit,cause){
 const receipt=stats.receipts[0]
 if(cause?.accessChallenge||stats.requests!==1||stats.receipts.length!==1||receipt?.requestedURL!==HOME
  ||receipt.finalURL!==HOME||receipt.status!==302||receipt.bodyComplete!==false
  ||receipt.headers?.location!==FANCLASH_CATALOG.parkedDomainRedirectUrl)return null
 Object.assign(audit,stats)
 const jobs=attachInventoryEvidence([],{
  status:'coverage-gap',surface:HOME,firstParty:false,listingComplete:false,pagesFetched:1,reportedTotal:null,indiaFacetCount:null,
  lifecycleCleanupAllowed:false,verifiedAt:receipt.completedAt,reason:'verified-domain-sale-redirect-without-employer-authority',
 })
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 return jobs
}

export async function runCurrentFanclash(options={},legacy){
 const entry=beginCurrentDeadline(),captured={};let caller,sourceMs=120000,io,page,physicalFailure,legacyMode=false,ready=false
 const audit={source:'fanclash',configuredEntry:HOME,originalHomepageHTML:null,companyGlobalTotal:null,companyIndiaTotal:null,rawVacancyRecords:null,qualifiedIndiaJobs:null,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,firstPartyEmployerQualified:false,programmesExecuted:false,applicationEndpointFetched:false,applicationsSubmitted:false,redirectFollowed:false,alternateProtocolAttempted:false,qualificationHold:'Configured transport observations only; domain-sale redirects are not employer recruitment authority. Vacancy membership, countries, complete criteria, company counts and cleanup remain unknown.'}
 const check=()=>checkCurrentEntry(entry,sourceMs,caller)
 const gap=cause=>{
  const stats=io?.stats()??{requests:0,receipts:[]},last=stats.receipts.at(-1),status=physicalFailure?last?.status:undefined,mismatch=typeof last?.finalURL==='string'&&last.finalURL!==HOME,timedOut=cause?.name==='TimeoutError',transportUnavailable=timedOut||cause instanceof TypeError||/^(?:E|ERR_|DEPTH_)/.test(cause?.cause?.code??cause?.code??'')
  Object.assign(audit,stats);const reason=status>=300&&status<400?'Configured public entry redirects to unqualified authority':page?'New configured publisher content requires native recruitment review':timedOut?'Aggregate source deadline exceeded':'Configured employer inventory unavailable'
  const error=Object.assign(new Error('Fanclash coverage gap: '+reason+(status!==undefined?'; HTTP '+status:'')+(last?.headers?.location?'; Location '+last.headers.location:''),{cause}),{code:'FANCLASH_COVERAGE_GAP',source:'fanclash',partial:true,softFailure:!mismatch,abortRetries:true,sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,failureKind:mismatch?'parser_or_contract_error':[401,403,429].includes(status)?'blocked_or_access_denied':status>=300&&status<400?'surface_drift_or_fail_closed':transportUnavailable?'network_or_timeout':'source_inventory_unavailable',inventoryEvidence:normalizeInventoryEvidence({status:'coverage-gap',surface:HOME,firstParty:false,listingComplete:false,pagesFetched:stats.requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason})})
  if(timedOut)error.name='TimeoutError';if(status!==undefined)Object.assign(error,{status,httpStatus:status,requestedUrl:HOME,requestUrl:HOME,responseUrl:last.finalURL,finalUrl:last.finalURL});Object.defineProperty(error,'nativeCollectionEvidence',{value:audit,configurable:true});caller?.throwIfAborted();return error
 }
 try{
  caller=options.signal;check();captured.signal=caller
  const read=key=>{check();try{const value=options[key];check();captured[key]=value;return value}finally{caller?.throwIfAborted()}}
  sourceMs=read('sourceTimeoutMs')??120000;need(Number.isSafeInteger(sourceMs)&&sourceMs>0&&sourceMs<=120000,'invalid source deadline');check()
  for(const key of['requestTimeoutMs','requestIntervalMs','fetchImpl','fetchPage'])read(key)
  need(captured.fetchImpl===undefined||typeof captured.fetchImpl==='function','invalid original Response transport');need(captured.fetchPage===undefined||typeof captured.fetchPage==='function','invalid explicit legacy callback');need(!(captured.fetchImpl!==undefined&&captured.fetchPage!==undefined),'mixed current and legacy transport')
  io=createCurrentReader({signal:caller,sourceTimeoutMs:sourceMs,requestTimeoutMs:captured.requestTimeoutMs,requestIntervalMs:captured.requestIntervalMs,fetchImpl:captured.fetchImpl},[[HOME,'html']],{entry,maxReads:1})
  if(captured.fetchPage){legacyMode=true;need(typeof legacy==='function','legacy diagnostics unavailable');const result=await bounded(()=>legacy({fetchPage:async(...args)=>(await bounded(()=>captured.fetchPage(...args),io)).value}),io);io.check();ready=true;return result.value}
  try{page=await io.read(HOME)}catch(error){physicalFailure=io.isObservedHTTPError(error);throw error}
  audit.originalHomepageHTML=page.text;io.check();throw Error('Configured newly accessible publisher remains unreviewed')
 }catch(original){
  caller?.throwIfAborted()
  let cause=original
  if(!physicalFailure)try{check();io?.check()}catch(expired){cause=expired}
  if(legacyMode||!io)throw cause
  const coverage=physicalFailure&&parkedDomainCoverage(io.stats(),audit,cause)
  if(coverage)return coverage
  throw gap(cause)
 }
 finally{closeOwned(io,ready||!physicalFailure,caller,gap,legacyMode)}
}
function closeOwned(io,checkCompletion,caller,gap,legacyMode){try{io?.close({checkCompletion})}catch(error){caller?.throwIfAborted();if(legacyMode)throw error;throw gap(error)}finally{caller?.throwIfAborted()}}
async function bounded(fn,io){const box=await waitCurrentValue(fn,{check:io.check,signal:io.signal});io.check();return box}
