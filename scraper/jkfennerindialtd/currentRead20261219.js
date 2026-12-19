import {createHash} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {boundedDeclaredPublicRead} from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import {requireNativeHttpResponse} from '../../scraper-support/shared/nativeHttpResponse.js'
import {disposeResponseBody} from '../../scraper-support/shared/responseBodyDisposal.js'
import {isHttpAccessChallenge} from '../../scraper-support/utils/fetch.js'
import {firstPartyFailure} from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
const SOURCE='jkfennerindialtd'
const ownedFailures=new WeakSet()
export const isOwnedFailure=error=>error&&typeof error==='object'&&ownedFailures.has(error)
export const need=(ok,message)=>{if(!ok){const error=firstPartyFailure(SOURCE,message);ownedFailures.add(error);throw error}}
export const sha=b=>createHash('sha256').update(b).digest('hex')
export function createCurrentReader(options,admitted,{redirects={},maxReads=100,roleURL=()=>false,entry}={}){
 const started=entryStarts.get(entry)??performance.now(),{caller,sourceMs,requestMs,interval,legacy,fetchImpl}=currentOptions(options)
 caller?.throwIfAborted();need(!legacy.some(Boolean),'unsupported metadata-free legacy callback')
 need(Number.isSafeInteger(sourceMs)&&sourceMs>0&&sourceMs<=180000&&Number.isSafeInteger(requestMs)&&requestMs>0&&requestMs<=15000&&Number.isSafeInteger(interval)&&interval>=0&&interval<=5000&&(fetchImpl||interval>=500),'invalid native request bounds')
 const allowed=new Map(admitted),owner=new AbortController(),expired=new DOMException(SOURCE+' source deadline exceeded','TimeoutError'),timer=setTimeout(()=>owner.abort(expired),Math.max(0,sourceMs-(performance.now()-started))),signal=caller?AbortSignal.any([caller,owner.signal]):owner.signal,receipts=[]
 let next=0,total=0,inFlight=false
 const check=()=>{caller?.throwIfAborted();if(performance.now()-started>=sourceMs&&!owner.signal.aborted)owner.abort(expired);signal.throwIfAborted()};try{check()}catch(error){clearTimeout(timer);owner.abort();throw error}
 return {check,signal,allowNativeDetail(url){check();need(roleURL(url),'unbound native detail URL');allowed.set(url,'json')},close({checkCompletion=false}={}){clearTimeout(timer);owner.abort();caller?.throwIfAborted();if(checkCompletion&&performance.now()-started>=sourceMs)throw expired},stats:()=>({requests:receipts.length,decodedBytes:total,sourceTimeoutMs:sourceMs,requestTimeoutMs:requestMs,requestIntervalMs:interval,receipts:structuredClone(receipts)}),async read(url,request={method:"GET"}){
  check();need(allowed.has(url)&&!inFlight&&receipts.length<maxReads,'unbound/concurrent/excessive native read');inFlight=true
  let receipt,observedHTTPError,requestStarted
  try{
   if(next>performance.now())try{await delay(next-performance.now(),undefined,{signal})}catch(error){check();throw error}
   check();next=performance.now()+interval;receipt={requestedURL:url,method:request.method,requestBody:request.body??null,requestedAt:new Date().toISOString(),bodyComplete:false};receipts.push(receipt)
   requestStarted=performance.now();const original=await boundedDeclaredPublicRead(url,{request,signal,timeoutMs:requestMs,overflowError:firstPartyFailure(SOURCE,'original native16MiB byte ceiling exceeded'),fetchImpl:async(requested,init)=>{
    checkRequest(caller,check,init.signal,requestStarted,requestMs);const response=await(fetchImpl??globalThis.fetch)(requested,{...init,credentials:'omit',cache:'no-store',headers:{Accept:'*/*','Accept-Encoding':'identity',...(request.method==='POST'?{'Content-Type':'application/json'}:{})}})
    try{
     checkRequest(caller,check,init.signal,requestStarted,requestMs);const metadata={status:response.status,url:response.url,headers:new Headers(response.headers),body:null};Object.assign(receipt,{status:metadata.status,finalURL:metadata.url,headers:Object.fromEntries(metadata.headers)});checkRequest(caller,check,init.signal,requestStarted,requestMs)
     if(redirects[requested]&&metadata.status===redirects[requested].status&&!isHttpAccessChallenge(metadata)){
      need(metadata.url===requested&&metadata.headers.get('location')===redirects[requested].target,'exact own native redirect changed')
     }else try{await requireNativeHttpResponse(metadata,requested,{context:SOURCE+' current native read',signal:init.signal,callerSignal:caller??null})}catch(error){observedHTTPError=error;throw error}
     if(response.body===undefined){
      // Existing offline adapters expose original bytes through arrayBuffer/text
      // with actual status/URL/headers. No metadata or publisher body is invented.
      need(typeof response.arrayBuffer==='function'||typeof response.text==='function','missing original public response body')
      let done=false
      return{status:response.status,url:response.url,headers:metadata.headers,body:{getReader(){return{async read(){if(done)return{done:true};done=true;let value;if(typeof response.arrayBuffer==='function'){const buffer=await response.arrayBuffer();need(buffer instanceof ArrayBuffer,'invalid original response arrayBuffer');value=new Uint8Array(buffer)}else{const text=await response.text();need(typeof text==='string'&&Buffer.byteLength(text)<=16*1024*1024,'original native16MiB byte ceiling exceeded');value=Buffer.from(text)}return{done:false,value}},cancel(){done=true},releaseLock(){}}}}}
     }
     return response
    }catch(error){disposeResponseBody(response,{bestEffort:true}).catch(()=>{});throw error}
   }})
   check();const bytes=Buffer.from(original.bodyBase64,'base64');total+=bytes.length;Object.assign(receipt,{bodyComplete:true,bodyBytes:bytes.length,bodySHA256:sha(bytes)})
   need(total<=32*1024*1024,'aggregate native32MiB byte ceiling exceeded')
   const kind=allowed.get(url),mime=original.headers['content-type']??'';if(kind==='binary'){need(/^application\/javascript(?:;|$)/i.test(mime),'original declared native binary MIME changed');return {bytes,sha256:receipt.bodySHA256,status:original.status,location:original.headers.location??null,text:null}}const pattern=kind==='json'?/^(?:application|text)\/json(?:;|$)/i:kind==='stylesheet'?/^text\/css(?:;|$)/i:kind==='html'?/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i:/^(?:application|text)\/(?:x-)?(?:java|ecma)script(?:;|$)/i
   need(pattern.test(mime),'original native media type MIME changed');const text=new TextDecoder('utf8',{fatal:true}).decode(bytes);check();return {text,bodyBase64:original.bodyBase64,headers:original.headers,sha256:receipt.bodySHA256,status:original.status,url:original.url,location:original.headers.location??null}
  }catch(error){caller?.throwIfAborted();if(observedHTTPError)throw observedHTTPError;check();throw error}
  finally{if(receipt)receipt.completedAt=new Date().toISOString();inFlight=false}
 }}
}

// Opaque entry tokens carry the earliest source clock across public dispatch and
// direct native entry without reading caller options or exposing a mutable time.
const entryStarts=new WeakMap()
export function beginCurrentDeadline(){const started=performance.now(),entry=Object.freeze({});entryStarts.set(entry,started);return entry}
function currentOptions(options){
 let caller
 try{
  caller=options.signal;caller?.throwIfAborted()
  return{caller,sourceMs:options.sourceTimeoutMs??options.collectionBudgetMs??90000,requestMs:options.requestTimeoutMs??15000,interval:options.requestIntervalMs??(options.fetchImpl?0:1000),
   legacy:[options.fetchPage,options.probeUrl,options.fetchText,options.fetchBrowserText,options.fetchProtocolTolerantText,options.fetchJson,options.fetchBrowserJson],fetchImpl:options.fetchImpl}
 }catch(error){caller?.throwIfAborted();throw error}
}
function checkRequest(caller,check,signal,started,timeout){
 caller?.throwIfAborted();check();signal.throwIfAborted()
 if(performance.now()-started>=timeout)throw new DOMException(SOURCE+' request deadline exceeded','TimeoutError')
}

