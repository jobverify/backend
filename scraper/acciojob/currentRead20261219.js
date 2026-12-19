import {setTimeout as delay} from 'node:timers/promises'
import {boundedDeclaredPublicRead} from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import {requireNativeHttpResponse} from '../../scraper-support/shared/nativeHttpResponse.js'
import {disposeResponseBody} from '../../scraper-support/shared/responseBodyDisposal.js'

export function createAccioPublicReader(options={}){
 const started=options.sourceStarted??performance.now()
 const {source='acciojob',fetchImpl=globalThis.fetch,signal:caller,allowedUrl}=options
 caller?.throwIfAborted()
 const timeoutMs=options.timeoutMs??120000,requestTimeoutMs=options.requestTimeoutMs??20000
 const interval=options.requestIntervalMs??(fetchImpl===globalThis.fetch?1000:0)
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>180000
  ||!Number.isSafeInteger(requestTimeoutMs)||requestTimeoutMs<1||requestTimeoutMs>20000
  ||!Number.isSafeInteger(interval)||interval<0||interval<1000&&fetchImpl===globalThis.fetch)throw RangeError(source+' invalid public time budget')
 const expired=new DOMException(source+' public collection deadline exceeded','TimeoutError')
 if(performance.now()-started>=timeoutMs)throw expired
 const owner=new AbortController(),signal=caller?AbortSignal.any([caller,owner.signal]):owner.signal
 const timer=setTimeout(()=>owner.abort(expired),Math.max(1,timeoutMs-(performance.now()-started)))
 const responses=[],blockedHosts=new Map()
 let next=0,count=0,total=0
 const fail=message=>Object.assign(Error(source+' '+message),{abortRetries:true,failureKind:'parser_or_contract_error',sourceScopeComplete:false,lifecycleCleanupAllowed:false})
 const check=()=>{caller?.throwIfAborted();if(performance.now()-started>=timeoutMs&&!owner.signal.aborted)owner.abort(expired);signal.throwIfAborted()}
 const waitFor=(operation,active=signal,checkBounds=check)=>new Promise((resolve,reject)=>{
  let settled=false
  const detach=()=>active.removeEventListener('abort',aborted)
  const stop=error=>{if(!settled){settled=true;detach();reject(error)}}
  const aborted=()=>stop(caller?.aborted?caller.reason:active.reason)
  active.addEventListener('abort',aborted,{once:true})
  try{checkBounds();active.throwIfAborted()}catch(error){stop(error);return}
  Promise.resolve().then(()=>{checkBounds();active.throwIfAborted();return operation()}).then(value=>{
   if(settled)return
   try{checkBounds();active.throwIfAborted()}catch(error){stop(error);return}
   settled=true;detach();resolve(value)
  },error=>{if(settled)return;try{checkBounds();active.throwIfAborted()}catch(reason){error=reason}stop(error)})
 })
 const read=async(url,init={})=>{
  check()
  if(!allowedUrl(url,init)||(init.method??'GET')!=='GET'||init.body!==undefined)throw fail('unreviewed public request')
  const host=new URL(url).host
  if(blockedHosts.has(host))throw blockedHosts.get(host)
  if(count>=96)throw fail('public request count budget exceeded')
  if(next>performance.now())await waitFor(()=>delay(next-performance.now(),undefined,{signal}))
  check();next=performance.now()+interval;count++
  const requestStarted=performance.now(),requestExpired=new DOMException(source+' public request deadline exceeded','TimeoutError')
  let requestSignal,observedHTTPError
  const checkRequest=()=>{check();if(performance.now()-requestStarted>=requestTimeoutMs)throw requestExpired;requestSignal?.throwIfAborted()}
  try{
   const packet=await boundedDeclaredPublicRead(url,{signal,timeoutMs:requestTimeoutMs,overflowError:fail('public response exceeds bounded byte budget'),fetchImpl:async(requested,request)=>{
    requestSignal=request.signal
    const response=await fetchImpl(requested,{...request,headers:{...request.headers,...init.headers},credentials:'omit'})
    try{checkRequest()}catch(error){disposeResponseBody(response,{bestEffort:true}).catch(()=>{});throw error}
    try{
     // Qualify the observed metadata before waiting for real-body disposal, so
     // a stalled cancel cannot erase an already in-budget physical denial.
     await requireNativeHttpResponse({status:response.status,statusText:response.statusText,url:response.url,headers:response.headers,body:null},requested,{context:source+' public response',signal:requestSignal,callerSignal:caller??null})
    }catch(error){
     observedHTTPError=error
     if(error.failureKind==='blocked_or_access_denied')blockedHosts.set(host,error)
     try{await disposeResponseBody(response,{signal:requestSignal,bestEffort:true})}catch{/* Keep the admitted physical result. */}
     caller?.throwIfAborted();throw error
    }
    try{checkRequest()}catch(error){disposeResponseBody(response,{bestEffort:true}).catch(()=>{});throw error}
    // Keep a bounded failure for legacy text-only transport test doubles.
    // Such an adapter never qualifies a successful original response.
    if(response.body===undefined){if(typeof response.text==='function')await waitFor(()=>response.text(),requestSignal,checkRequest);throw fail('observed public Response stream is required')}
    const body=response.body;let size=0
    return {status:response.status,url:response.url,headers:response.headers,body:body===null?null:{
     cancel:reason=>body.cancel(reason),getReader(){
      checkRequest();const reader=body.getReader()
      return {async read(){checkRequest();const part=await reader.read();checkRequest();if(!part.done){size+=part.value?.byteLength??0;if(size>8*1024*1024)throw fail('public response body exceeds reviewed limit')}return part},
       cancel:reason=>reader.cancel(reason),releaseLock:()=>reader.releaseLock()}
     },
    }}
   }})
   checkRequest();const bytes=Buffer.from(packet.bodyBase64,'base64');total+=bytes.length
   if(total>32*1024*1024)throw fail('aggregate public response byte budget exceeded')
   const body=new TextDecoder('utf-8',{fatal:true}).decode(bytes);checkRequest()
   responses.push({url,method:'GET',status:packet.status,body,completedAt:new Date().toISOString()})
   return {ok:true,status:200,url,headers:new Headers(packet.headers),body:{cancel:async()=>{}},text:async()=>{check();return body},json:async()=>{check();const value=JSON.parse(body);check();return value}}
  }catch(error){caller?.throwIfAborted();if(observedHTTPError)throw observedHTTPError;checkRequest();throw error}
 }
 return {read,responses,signal,check,waitFor:operation=>waitFor(operation),fail,dispose(){clearTimeout(timer);owner.abort()}}
}
