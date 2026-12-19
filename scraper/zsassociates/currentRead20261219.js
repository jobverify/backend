import {createHash} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {boundedDeclaredPublicRead} from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import {requireNativeHttpResponse} from '../../scraper-support/shared/nativeHttpResponse.js'
import {disposeResponseBody} from '../../scraper-support/shared/responseBodyDisposal.js'

const maintenanceSHA256='991fc634c3cf8128889e6550fbf6504695f385ec94a1c90c3a4d3f9c6d032077'
const failure=(message,extra={})=>Object.assign(Error('ZS Associates public jobs: '+message),{
 abortRetries:true,softFailure:false,failureKind:'parser_or_contract_error',
 sourceScopeComplete:false,lifecycleCleanupAllowed:false,...extra,
})
export function currentZSReader(options={}){
 const started=performance.now(),caller=options.signal
 caller?.throwIfAborted()
 const timeoutMs=options.sourceTimeoutMs??180000,requestTimeoutMs=options.requestTimeoutMs??20000
 const interval=options.requestIntervalMs??1000,fetchImpl=options.fetchImpl??globalThis.fetch
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>180000
  ||!Number.isSafeInteger(requestTimeoutMs)||requestTimeoutMs<1||requestTimeoutMs>20000
  ||!Number.isSafeInteger(interval)||interval<0||interval<1000&&fetchImpl===globalThis.fetch)throw RangeError('Invalid ZS current source limits')
 const owner=new AbortController(),expired=new DOMException('ZS Associates source deadline exceeded','TimeoutError')
 const signal=caller?AbortSignal.any([caller,owner.signal]):owner.signal
 const timer=setTimeout(()=>owner.abort(expired),timeoutMs),receipts=[]
 let next=0,total=0
 const check=()=>{caller?.throwIfAborted();if(performance.now()-started>=timeoutMs&&!owner.signal.aborted)owner.abort(expired);signal.throwIfAborted()}
 return {check,receipts,close(){clearTimeout(timer);owner.abort()},async read(url){
  check();const u=new URL(url)
  if(u.origin!=='https://jobs.zs.com'||u.pathname!=='/api/jobs'||u.username||u.password||u.hash
   ||u.searchParams.get('country')!=='India'||receipts.length>=96)throw failure('Unbound current listing request')
  if(next>performance.now())try{await delay(next-performance.now(),undefined,{signal})}catch(error){check();throw error}
  check();next=performance.now()+interval
  const receipt={url,method:'GET',requestedAt:new Date().toISOString()};receipts.push(receipt)
  let observedHTTPError,requestSignal;const requestStarted=performance.now(),requestExpired=new DOMException('ZS Associates request deadline exceeded','TimeoutError'),checkRequest=()=>{check();if(performance.now()-requestStarted>=requestTimeoutMs)throw requestExpired;requestSignal?.throwIfAborted()}
  try{
   const packet=await boundedDeclaredPublicRead(url,{signal,timeoutMs:requestTimeoutMs,overflowError:failure('Original response exceeds 16MiB'),fetchImpl:async(requested,init)=>{
    requestSignal=init.signal;const response=await fetchImpl(requested,{...init,credentials:'omit',headers:{...init.headers,Accept:'application/json'}})
    try{checkRequest();Object.assign(receipt,{status:response.status,finalUrl:response.url,contentType:response.headers.get('content-type')});checkRequest()}catch(error){disposeResponseBody(response,{bestEffort:true}).catch(()=>{});throw error}
    try{await requireNativeHttpResponse({status:response.status,statusText:response.statusText,url:response.url,headers:response.headers,body:null},requested,{context:'ZS current native listing',signal:init.signal,callerSignal:caller??null})}
    catch(error){observedHTTPError=error;try{await disposeResponseBody(response,{signal:init.signal,bestEffort:true})}catch{/* Preserve the timely HTTP result. */}caller?.throwIfAborted();throw error}
    try{checkRequest()}catch(error){disposeResponseBody(response,{bestEffort:true}).catch(()=>{});throw error}
    const body=response.body
    return {status:response.status,url:response.url,headers:response.headers,body:body===null?null:{
     cancel:reason=>body.cancel(reason),getReader(){
      checkRequest();const reader=body.getReader()
      return {async read(){checkRequest();const part=await reader.read();checkRequest();return part},
       cancel:reason=>reader.cancel(reason),releaseLock:()=>reader.releaseLock()}
     },
    }}
   }})
   checkRequest();const bytes=Buffer.from(packet.bodyBase64,'base64');total+=bytes.length
   if(total>32*1024*1024)throw failure('Aggregate listing byte budget exceeded')
   const sha256=createHash('sha256').update(bytes).digest('hex')
   Object.assign(receipt,{bytes:bytes.length,sha256,completedAt:new Date().toISOString()})
   if(bytes.length===12791&&sha256===maintenanceSHA256)throw failure('Reviewed maintenance page returned instead of public listings (HTTP 200)',{
    softFailure:true,upstreamOutage:true,failureKind:'network_or_timeout',httpStatus:200,status:200,
    sourceAvailability:'publisher-maintenance',nativeCollectionEvidence:{source:'zsassociates',originalResponses:receipts,
     maintenanceDocumentSHA256:sha256,companyGlobalTotal:null,companyIndiaTotal:null,
     sourceScopeComplete:false,lifecycleCleanupAllowed:false,companyIndiaZeroProven:false},
   })
   if(!/^(?:application|text)\/(?:[a-z0-9][a-z0-9.+_-]*\+)?json(?:\s*;[^\r\n]*)?$/i.test(packet.headers['content-type']??''))throw failure('Current listing JSON MIME changed',{httpStatus:packet.status})
   const payload=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));checkRequest();return payload
  }catch(error){caller?.throwIfAborted();if(observedHTTPError)throw observedHTTPError;checkRequest();throw error}
 }}
}
