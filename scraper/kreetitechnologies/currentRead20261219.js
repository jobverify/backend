import {createHash} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {boundedDeclaredPublicRead} from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import {requireNativeHttpResponse} from '../../scraper-support/shared/nativeHttpResponse.js'
import {disposeResponseBody} from '../../scraper-support/shared/responseBodyDisposal.js'

export const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
export const failure=message=>Object.assign(new Error('Kreeti current publication: '+message),{softFailure:true,failureKind:'coverage_gap',abortRetries:true,lifecycleCleanupAllowed:false,sourceScopeComplete:false})
export const need=(ok,message)=>{if(!ok)throw failure(message)}
const starts=new WeakMap()
const disposedBodies=new WeakSet()
const disposeNow=(response,reason)=>{
 let pending
 try{const body=response.body;if(!body||disposedBodies.has(body))return Promise.resolve();disposedBodies.add(body);pending=body.cancel(reason);Promise.resolve(pending).catch(()=>{})}catch{pending=undefined}
 return disposeResponseBody({body:{cancel:()=>pending}},{reason,bestEffort:true})
}
export function beginCurrentDeadline(){const entry=Object.freeze({});starts.set(entry,performance.now());return entry}
export function createCurrentReader(options,allowed,entry){
 const started=starts.get(entry)??performance.now()
 let caller,configuration
 try{
  caller=options.signal;caller?.throwIfAborted()
  configuration={sourceMs:options.sourceTimeoutMs??120000,requestMs:options.requestTimeoutMs??15000,interval:options.requestIntervalMs??1000,maxRequests:options.maxRequests??32,fetchImpl:options.fetchImpl,now:options.now,
   legacy:[options.fetchPage,options.probeUrl,options.fetchText,options.fetchBrowserText,options.fetchProtocolTolerantText]}
 }catch(error){caller?.throwIfAborted();throw error}
 caller?.throwIfAborted()
 const {sourceMs,requestMs,interval,maxRequests,fetchImpl}=configuration
 need(Number.isSafeInteger(sourceMs)&&sourceMs>0&&sourceMs<=180000&&Number.isSafeInteger(requestMs)&&requestMs>0&&requestMs<=15000&&Number.isSafeInteger(interval)&&interval>=0&&interval<=5000&&Number.isSafeInteger(maxRequests)&&maxRequests>0&&maxRequests<=64&&(!fetchImpl||typeof fetchImpl==='function'),'invalid source request bounds')
 const owner=new AbortController(),expired=new DOMException('Kreeti source deadline exceeded','TimeoutError'),signal=caller?AbortSignal.any([caller,owner.signal]):owner.signal
 const timer=setTimeout(()=>owner.abort(expired),Math.max(0,sourceMs-(performance.now()-started))),originals=[]
 let next=0,total=0,inFlight=false
 const check=()=>{caller?.throwIfAborted();if(performance.now()-started>=sourceMs&&!owner.signal.aborted)owner.abort(expired);signal.throwIfAborted()}
 try{check()}catch(error){clearTimeout(timer);owner.abort();throw error}
 const checkRequest=(requestSignal,requestStarted)=>{caller?.throwIfAborted();check();requestSignal.throwIfAborted();if(performance.now()-requestStarted>=requestMs)throw new DOMException('Kreeti request deadline exceeded','TimeoutError')}
 return {configuration,signal,caller,check,originals,
  close(success=false){clearTimeout(timer);owner.abort();caller?.throwIfAborted();if(success&&performance.now()-started>=sourceMs)throw expired},
  async legacyFetch(url,init){check();need(allowed.has(url),'unbound historical read');const response=await(fetchImpl??globalThis.fetch)(url,{...init,signal:AbortSignal.any([init.signal,signal])});try{check();return response}catch(error){disposeNow(response,error).catch(()=>{});throw error}},
  async read(url,{first=false}={}){
   check();need(allowed.has(url)&&!inFlight&&originals.length<maxRequests,'unbound/concurrent/excessive current read');inFlight=true
   let observedHTTPError,receipt,requestStarted,firstPending,firstConsumed=false,firstFailed=false,firstFailure
   try{
    if(next>performance.now())try{await delay(next-performance.now(),undefined,{signal})}catch(error){check();throw error}
    check();next=performance.now()+interval;receipt={url,method:'GET',requestedAt:new Date().toISOString(),bodyComplete:false};originals.push(receipt)
    requestStarted=performance.now()
    // Preserve the public historical entry's synchronous first-fetch start.
    // Own a late result even if cancellation prevents the bounded reader from
    // ever entering its transport callback. All later reads use that callback.
    if(first){
     firstPending=Promise.resolve((fetchImpl??globalThis.fetch)(url,{method:'GET',redirect:fetchImpl?'error':'manual',credentials:'omit',cache:'no-store',signal,
      headers:{Accept:'text/html,application/json,*/*;q=0.5','User-Agent':'Mozilla/5.0 (compatible; Jobverify scraper)'}}))
     firstPending.then(response=>{if(!firstConsumed&&(firstFailed||signal.aborted))disposeNow(response,firstFailed?firstFailure:signal.reason).catch(()=>{})},()=>{})
    }
    checkRequest(signal,requestStarted);const original=await boundedDeclaredPublicRead(url,{signal,timeoutMs:Math.max(1,Math.floor(requestMs-(performance.now()-requestStarted))),overflowError:failure('original body bounds exceeded'),fetchImpl:async(requested,init)=>{
     checkRequest(init.signal,requestStarted)
     if(first)firstConsumed=true
     const response=await(first?firstPending:(fetchImpl??globalThis.fetch)(requested,{...init,redirect:'manual',credentials:'omit',cache:'no-store'}))
     try{
      checkRequest(init.signal,requestStarted)
      const metadata={status:response.status,url:response.url,headers:new Headers(response.headers),body:null}
      Object.assign(receipt,{status:metadata.status,finalURL:metadata.url,headers:Object.fromEntries(metadata.headers)})
      checkRequest(init.signal,requestStarted)
      try{await requireNativeHttpResponse(metadata,requested,{context:'Kreeti native HTTP',signal:init.signal,callerSignal:caller??null})}catch(error){observedHTTPError=error;throw error}
      const kind=allowed.get(url),mime=metadata.headers.get('content-type')??'',pattern=kind==='html'?/^text\/html(?:;|$)/i:kind==='stylesheet'?/^text\/css(?:;|$)/i:/^(?:application|text)\/javascript(?:;|$)/i
      need(pattern.test(mime),'native response MIME changed');need(Number(metadata.headers.get('content-length'))<=1500000,'native response body exceeds bounds')
      checkRequest(init.signal,requestStarted);return response
     }catch(error){await disposeNow(response,error);caller?.throwIfAborted();throw error}
    }})
    checkRequest(signal,requestStarted);const bytes=Buffer.from(original.bodyBase64,'base64');total+=bytes.length
    Object.assign(receipt,{...original,finalURL:original.url,url,bodyComplete:true,bytes:bytes.length,sha256:sha(bytes)})
    need(bytes.length<=1500000&&total<=16*1024*1024,'native aggregate/body bounds exceeded');checkRequest(signal,requestStarted)
    const text=new TextDecoder('utf8',{fatal:true}).decode(bytes);checkRequest(signal,requestStarted);return {...receipt,text}
   }catch(error){
    let selected=error;try{caller?.throwIfAborted();if(observedHTTPError)throw observedHTTPError;if(typeof requestStarted==='number')checkRequest(signal,requestStarted);else check()}catch(priority){selected=priority}firstFailed=true;firstFailure=selected
    if(firstPending&&!firstConsumed)firstPending.then(response=>disposeNow(response,firstFailure).catch(()=>{}),()=>{})
    caller?.throwIfAborted();throw selected
   }
   finally{if(receipt)receipt.completedAt=new Date().toISOString();inFlight=false}
  },
 }
}
