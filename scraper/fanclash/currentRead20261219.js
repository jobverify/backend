import {createHash} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {boundedDeclaredPublicRead} from './currentPublicRead20261220.js'
import {requireNativeHttpResponse} from '../../scraper-support/shared/nativeHttpResponse.js'
import {disposeResponseBody} from '../../scraper-support/shared/responseBodyDisposal.js'
import {isHttpAccessChallenge} from '../../scraper-support/utils/fetch.js'
import {firstPartyFailure} from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import {waitCurrentValue} from './currentAwait20261220.js'
const SOURCE='fanclash'
export const need=(ok,message)=>{if(!ok)throw firstPartyFailure(SOURCE,message)}
export const sha=b=>createHash('sha256').update(b).digest('hex')
export function createCurrentReader(options,admitted,{redirects={},acceptedStatuses={},maxReads=12,roleURL=()=>false,learnedURL=()=>false,entry}={}){
 const started=entryStarts.get(entry)??performance.now(),{caller,sourceMs,requestMs,interval,legacy,fetchImpl}=currentOptions(options,started)
 caller?.throwIfAborted();need(!legacy.some(Boolean),'unsupported metadata-free legacy callback')
 need(Number.isSafeInteger(sourceMs)&&sourceMs>0&&sourceMs<=120000&&Number.isSafeInteger(requestMs)&&requestMs>0&&requestMs<=10000&&Number.isSafeInteger(interval)&&interval>=0&&interval<=5000&&(fetchImpl||interval>=1100),'invalid native request bounds')
 const observedHTTP=new WeakSet(),allowed=new Map(admitted),owner=new AbortController(),expired=new DOMException(SOURCE+' source deadline exceeded','TimeoutError'),timer=setTimeout(()=>owner.abort(expired),Math.max(0,sourceMs-(performance.now()-started))),signal=caller?AbortSignal.any([caller,owner.signal]):owner.signal,receipts=[]
 let next=0,total=0,inFlight=false
 const check=()=>{caller?.throwIfAborted();if(performance.now()-started>=sourceMs&&!owner.signal.aborted)owner.abort(expired);signal.throwIfAborted()};try{check()}catch(error){clearTimeout(timer);owner.abort();throw error}
 return {check,signal,remainingMs(){check();return Math.max(1,Math.floor(sourceMs-(performance.now()-started)))},isObservedHTTPError:error=>observedHTTP.has(error),allowDeclared(url,kind){check();need(learnedURL(url,kind),'unbound learned public read');allowed.set(url,kind)},allowNativeDetail(url){check();need(roleURL(url),'unbound native detail URL');allowed.set(url,'html')},close({checkCompletion=false}={}){clearTimeout(timer);owner.abort();caller?.throwIfAborted();if(checkCompletion&&performance.now()-started>=sourceMs)throw expired},stats:()=>({requests:receipts.length,decodedBytes:total,sourceTimeoutMs:sourceMs,requestTimeoutMs:requestMs,requestIntervalMs:interval,receipts:structuredClone(receipts)}),async read(url){
  check();need(allowed.has(url)&&!inFlight&&receipts.length<maxReads,'unbound/concurrent/excessive native read');inFlight=true
  let receipt,observedHTTPError,requestStarted,completedRead=false
  try{
   if(next>performance.now())try{await delay(next-performance.now(),undefined,{signal})}catch(error){check();throw error}
   check();next=performance.now()+interval;receipt={requestedURL:url,method:'GET',requestedAt:new Date().toISOString(),bodyComplete:false};receipts.push(receipt)
   requestStarted=performance.now();const original=await boundedDeclaredPublicRead(url,{signal,timeoutMs:Math.min(requestMs,Math.max(1,Math.floor(sourceMs-(performance.now()-started)))),overflowError:firstPartyFailure(SOURCE,'original native4000000-byte ceiling exceeded'),fetchImpl:async(requested,init)=>{
    const boundary=()=>checkRequest(caller,check,init.signal,requestStarted,requestMs)
    boundary();const {value:response}=await waitCurrentValue(()=>(fetchImpl??globalThis.fetch)(requested,{...init,headers:{...init.headers,Accept:allowed.get(requested)==='html'?'text/html':allowed.get(requested)==='stylesheet'?'text/css':allowed.get(requested)==='json'?'application/json':'application/javascript,text/javascript'},credentials:'omit',cache:'no-store'}),{check:boundary,signal:init.signal,disposeLate:value=>{disposeResponseBody(value,{bestEffort:true}).catch(()=>{})}})
    try{
     const metadata=readResponseMetadata(response,receipt,requested,()=>checkRequest(caller,check,init.signal,requestStarted,requestMs),error=>{observedHTTPError=error;observedHTTP.add(error)});checkRequest(caller,check,init.signal,requestStarted,requestMs)
     if(acceptedStatuses[requested]?.includes(metadata.status)&&!isHttpAccessChallenge(metadata)){need(metadata.url===requested,'accepted original status identity changed')}else if(redirects[requested]&&metadata.status===redirects[requested].status&&!isHttpAccessChallenge(metadata)){
      need(metadata.url===requested&&metadata.headers.get('location')===redirects[requested].target,'exact own native redirect changed')
     }else try{await requireNativeHttpResponse(metadata,requested,{context:SOURCE+' current native read',signal:init.signal,callerSignal:caller??null})}catch(error){observedHTTPError=error;if(error&&typeof error==='object')observedHTTP.add(error);throw error}
     return {response}
    }catch(error){disposeResponseBody(response,{bestEffort:true}).catch(()=>{});throw error}
   }})
   checkRequest(caller,check,signal,requestStarted,requestMs);const bytes=Buffer.from(original.bodyBase64,'base64');total+=bytes.length;Object.assign(receipt,{bodyComplete:true,bodyBytes:bytes.length,bodySHA256:sha(bytes),bodyBase64:original.bodyBase64})
   need(total<=16*1024*1024,'aggregate native16MiB byte ceiling exceeded')
   const kind=allowed.get(url),mime=original.headers['content-type']??'';if(kind==='binary'){need(/^application\/javascript(?:;|$)/i.test(mime),'original declared native binary MIME changed');checkRequest(caller,check,signal,requestStarted,requestMs);completedRead=true;return {bytes,sha256:receipt.bodySHA256,status:original.status,location:original.headers.location??null,text:null}}const pattern=kind==='json'?/^application\/(?:[a-z0-9.+-]*\+)?json(?:;|$)/i:kind==='stylesheet'?/^text\/css(?:;|$)/i:kind==='html'?/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i:/^(?:application|text)\/(?:x-)?(?:java|ecma)script(?:;|$)/i
   need(pattern.test(mime),'original native MIME changed');const text=new TextDecoder('utf8',{fatal:true}).decode(bytes);checkRequest(caller,check,signal,requestStarted,requestMs);completedRead=true;return {text,sha256:receipt.bodySHA256,status:original.status,headers:original.headers,bodyBase64:original.bodyBase64,url:original.url,location:original.headers.location??null}
  }catch(error){caller?.throwIfAborted();if(observedHTTPError)throw observedHTTPError;if(requestStarted!==undefined)checkRequest(caller,check,signal,requestStarted,requestMs);else check();throw error}
  finally{if(receipt)receipt.completedAt=new Date().toISOString();inFlight=false;caller?.throwIfAborted();if(completedRead)checkRequest(caller,check,signal,requestStarted,requestMs)}
 }}
}

// Opaque entry tokens carry the earliest source clock across public dispatch and
// direct native entry without reading caller options or exposing a mutable time.
const entryStarts=new WeakMap()
export function checkCurrentEntry(entry,sourceMs,caller){caller?.throwIfAborted();const start=entryStarts.get(entry);need(start!==undefined,'invalid private entry token');if(performance.now()-start>=sourceMs)throw new DOMException(SOURCE+' source deadline exceeded','TimeoutError')}
export function beginCurrentDeadline(){const started=performance.now(),entry=Object.freeze({});entryStarts.set(entry,started);return entry}
function currentOptions(options,started){
 let caller,sourceMs=120000
 const check=()=>{caller?.throwIfAborted();if(performance.now()-started>=sourceMs)throw new DOMException(SOURCE+' source deadline exceeded','TimeoutError')}
 try{
  caller=options.signal;check()
  const read=key=>{check();const value=options[key];check();return value}
  sourceMs=read('sourceTimeoutMs')??120000
  need(Number.isSafeInteger(sourceMs)&&sourceMs>0&&sourceMs<=120000,'invalid source budget');check()
  const fetchImpl=read('fetchImpl')
  need(fetchImpl==null||typeof fetchImpl==='function','invalid original HTTP Response transport')
  return{caller,fetchImpl,sourceMs,requestMs:read('requestTimeoutMs')??10000,interval:read('requestIntervalMs')??(fetchImpl?0:1100),legacy:['fetchPage','probeUrl','fetchText','fetchBrowserText','fetchProtocolTolerantText','fetchJson','fetchBrowserJson'].map(read)}
 }catch(error){check();throw error}
}
function checkRequest(caller,check,signal,started,timeout){
 caller?.throwIfAborted();check();signal.throwIfAborted()
 if(performance.now()-started>=timeout)throw new DOMException(SOURCE+' request deadline exceeded','TimeoutError')
}


function readResponseMetadata(response,receipt,requested,check,observe){
 let status,url,stage='status',urlObserved=false
 try{
  check();status=response.status;receipt.status=status;check()
  stage='url';url=response.url;receipt.finalURL=url;urlObserved=true;check()
  stage='headers';const headers=new Headers(response.headers);receipt.headers=Object.fromEntries(headers);check()
  return {status,url,headers,body:null}
 }catch(cause){
  check();if(![401,403,429].includes(status))throw cause
  const mismatch=urlObserved&&url!==requested,error=Object.assign(new Error(SOURCE+' native HTTP '+status+'; '+stage+' metadata unavailable',{cause}),{
   status,httpStatus:status,requestedUrl:requested,responseUrl:urlObserved?url:null,responseIdentityQualified:urlObserved&&!mismatch,responseMetadataComplete:false,unreadableMetadata:stage,
   softFailure:!mismatch,upstreamOutage:!mismatch,failureKind:mismatch?'parser_or_contract_error':'blocked_or_access_denied',abortRetries:true,lifecycleCleanupAllowed:false,sourceScopeComplete:false,
  })
  observe(error);throw error
 }
}
