// Default native-fetch transport only. Legacy text/page callbacks remain in
// their historical adapters; this does not qualify a current publisher model.
export function createTerminalHttp({source,signal:caller,allowed,maxRequests,userAgent='Jobverify public careers reader'}){
 const audit={source,transportEvidenceOnly:true,sourceIdentityQualified:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
  companyGlobalTotal:null,companyIndiaTotal:null,rawPages:[],originStopped:false}
 let nextStart=0,stopped=false
 const timeout=()=>Object.assign(new DOMException(source+' public request deadline exceeded','TimeoutError'),{failureKind:'network_or_timeout'})
 const describe=error=>({name:error?.name??typeof error,message:String(error?.message??error),code:error?.code??null,causeCode:error?.cause?.code??null,causeMessage:error?.cause?.message??null})
 const decorate=(original,kind)=>{
  const error=original&&typeof original==='object'&&Object.isExtensible(original)?original:new Error(source+' public request failed',{cause:original})
  Object.assign(error,{softFailure:true,failureKind:kind,abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false})
  Object.defineProperty(error,'nativeCollectionEvidence',{value:audit,configurable:true});return error
 }
 return{audit,async read(url,{json=false}={}){
  caller?.throwIfAborted()
  if(stopped||!allowed.has(url)||audit.rawPages.length>=maxRequests)throw decorate(Error(source+' unbound/excessive request or stopped origin'),'coverage_gap')
  while(performance.now()<nextStart){
   await new Promise((resolve,reject)=>{const timer=setTimeout(done,Math.max(1,Math.ceil(nextStart-performance.now())));function done(){caller?.removeEventListener('abort',abort);resolve()}function abort(){clearTimeout(timer);caller.removeEventListener('abort',abort);reject(caller.reason)}caller?.addEventListener('abort',abort,{once:true});if(caller?.aborted)abort()})
   caller?.throwIfAborted()
  }
  const started=performance.now(),deadline=started+20000,owner=new AbortController(),expired=timeout(),combined=caller?AbortSignal.any([caller,owner.signal]):owner.signal
  const timer=setTimeout(()=>owner.abort(expired),20000),check=()=>{caller?.throwIfAborted();if(performance.now()>=deadline&&!owner.signal.aborted)owner.abort(expired);combined.throwIfAborted()}
  const request={method:'GET',redirect:'manual',credentials:'omit',headers:{Accept:json?'application/json':'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8','User-Agent':userAgent}}
  const receipt={url,method:'GET',request,requestedAt:new Date().toISOString(),bodyComplete:false};audit.rawPages.push(receipt);nextStart=started+1000
  let response,denial,complete=false,disposed=false
  const dispose=()=>{if(disposed)return;disposed=true;try{Promise.resolve(response?.body?.cancel()).catch(()=>{})}catch{/* Best effort; never replace the physical status/caller. */}}
  try{
   check();const fetch=globalThis.fetch;check();response=await fetch(url,{...request,signal:combined});check()
   const status=response.status;check();receipt.status=status
   if([401,402,403,406,407,429,451].includes(status)){
    denial=Object.assign(Error(source+' public HTTP '+status+'; origin stopped'),{status,statusCode:status,failureKind:'blocked_or_access_denied'})
    try{receipt.finalURL=response.url;caller?.throwIfAborted();receipt.headers=Object.fromEntries(response.headers);caller?.throwIfAborted()}catch(error){caller?.throwIfAborted();receipt.metadataError=describe(error)}
    throw denial
   }
   receipt.finalURL=response.url;check();receipt.redirected=response.redirected;check();receipt.headers=Object.fromEntries(response.headers);check()
   if(/challenge/i.test(receipt.headers['cf-mitigated']??'')){denial=Object.assign(Error(source+' public access challenge; origin stopped'),{status,statusCode:status,failureKind:'blocked_or_access_denied'});throw denial}
   if(status!==200||receipt.finalURL!==url||receipt.redirected!==false)throw Object.assign(Error(source+' public HTTP/response identity changed'),{status,statusCode:status,failureKind:'surface_drift_or_fail_closed'})
   const text=await response.text();check();receipt.decodedTextBytes=Buffer.byteLength(text);receipt.bodyComplete=true
   if(/cf-chl-|\/cdn-cgi\/challenge-platform|<title[^>]*>\s*(?:Just a moment|Access Denied|Vercel Security Checkpoint)/i.test(text)){denial=Object.assign(Error(source+' public body challenge; origin stopped'),{status,statusCode:status,failureKind:'blocked_or_access_denied'});throw denial}
   check();complete=true;return{status,url:receipt.finalURL,text}
  }catch(original){
   stopped=true;audit.originStopped=true
   if(!complete)dispose()
   caller?.throwIfAborted()
   if(denial){receipt.error=describe(denial);throw decorate(denial,'blocked_or_access_denied')}
   let error=original;try{check()}catch(owned){error=owned}
   caller?.throwIfAborted();receipt.error=describe(error)
   throw decorate(error,error?.failureKind??(/fetch failed|ENOTFOUND|ECONN|TLS|certificate|timeout/i.test(String(error?.message)+' '+String(error?.cause?.code))?'network_or_timeout':'coverage_gap'))
  }finally{clearTimeout(timer);receipt.completedAt=new Date().toISOString();caller?.throwIfAborted()}
 }}
}
