import {createHash} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {boundedDeclaredPublicRead} from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import {requireNativeHttpResponse} from '../../scraper-support/shared/nativeHttpResponse.js'
import {disposeResponseBody} from '../../scraper-support/shared/responseBodyDisposal.js'
import {isHttpAccessChallenge} from '../../scraper-support/utils/fetch.js'
import {firstPartyFailure} from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
const SOURCE='fordmotorpvtltd'
export const need=(ok,message)=>{if(!ok)throw firstPartyFailure(SOURCE,message)}
export const sha=b=>createHash('sha256').update(b).digest('hex')
export function createCurrentReader(options,admitted,{redirects={},maxReads=100,roleURL=()=>false,entry}={}){
 const started=entryStarts.get(entry)??performance.now(),{caller,sourceMs,requestMs,interval,legacy,fetchImpl}=currentOptions(options)
 caller?.throwIfAborted();need(!legacy.some(Boolean),'unsupported metadata-free legacy callback')
 need(Number.isSafeInteger(sourceMs)&&sourceMs>0&&sourceMs<=180000&&Number.isSafeInteger(requestMs)&&requestMs>0&&requestMs<=15000&&Number.isSafeInteger(interval)&&interval>=0&&interval<=5000&&(fetchImpl||interval>=1000),'invalid native request bounds')
 const allowed=new Map(admitted),owner=new AbortController(),expired=new DOMException(SOURCE+' source deadline exceeded','TimeoutError'),timer=setTimeout(()=>owner.abort(expired),Math.max(0,sourceMs-(performance.now()-started))),signal=caller?AbortSignal.any([caller,owner.signal]):owner.signal,receipts=[]
 let next=0,total=0,inFlight=false
 const check=()=>{caller?.throwIfAborted();if(performance.now()-started>=sourceMs&&!owner.signal.aborted)owner.abort(expired);signal.throwIfAborted()};try{check()}catch(error){clearTimeout(timer);owner.abort();throw error}
 return {check,signal,allowNativeDetail(url){check();need(roleURL(url),'unbound native detail URL');allowed.set(url,'html')},close({checkCompletion=false}={}){clearTimeout(timer);owner.abort();caller?.throwIfAborted();if(checkCompletion&&performance.now()-started>=sourceMs)throw expired},stats:()=>({requests:receipts.length,decodedBytes:total,sourceTimeoutMs:sourceMs,requestTimeoutMs:requestMs,requestIntervalMs:interval,receipts:structuredClone(receipts)}),async read(url){
  check();need(allowed.has(url)&&!inFlight&&receipts.length<maxReads,'unbound/concurrent/excessive native read');inFlight=true
  let receipt,observedHTTPError,requestStarted
  try{
   if(next>performance.now())try{await delay(next-performance.now(),undefined,{signal})}catch(error){check();throw error}
   check();next=performance.now()+interval;receipt={requestedURL:url,method:'GET',requestedAt:new Date().toISOString(),bodyComplete:false};receipts.push(receipt)
   requestStarted=performance.now();const original=await boundedDeclaredPublicRead(url,{signal,timeoutMs:requestMs,overflowError:firstPartyFailure(SOURCE,'original native16MiB byte ceiling exceeded'),fetchImpl:async(requested,init)=>{
    checkRequest(caller,check,init.signal,requestStarted,requestMs);const response=await(fetchImpl??globalThis.fetch)(requested,{...init,credentials:'omit',cache:'no-store'})
    try{
     checkRequest(caller,check,init.signal,requestStarted,requestMs);const metadata=readResponseMetadata(response,receipt,requested,()=>checkRequest(caller,check,init.signal,requestStarted,requestMs),caller,error=>{observedHTTPError=error});checkRequest(caller,check,init.signal,requestStarted,requestMs)
     if(redirects[requested]&&metadata.status===redirects[requested].status&&!isHttpAccessChallenge(metadata)){
      need(metadata.url===requested&&metadata.headers.get('location')===redirects[requested].target,'exact own native redirect changed')
      receipt.bodyNotRead=true;disposeResponseBody(response,{bestEffort:true}).catch(()=>{});return metadata
     }else try{await requireNativeHttpResponse(metadata,requested,{context:SOURCE+' current native read',signal:init.signal,callerSignal:caller??null})}catch(error){observedHTTPError=error;throw error}
     return response
    }catch(error){disposeResponseBody(response,{bestEffort:true}).catch(()=>{});throw error}
   }})
   check();if(receipt.bodyNotRead)return{text:null,sha256:null,status:original.status,location:original.headers.location??null};const bytes=Buffer.from(original.bodyBase64,'base64');total+=bytes.length;Object.assign(receipt,{bodyComplete:true,bodyBytes:bytes.length,bodySHA256:sha(bytes)})
   need(total<=32*1024*1024,'aggregate native32MiB byte ceiling exceeded')
   const kind=allowed.get(url),mime=original.headers['content-type']??'';if(kind==='binary'){need(/^application\/javascript(?:;|$)/i.test(mime),'original declared native binary MIME changed');return {bytes,sha256:receipt.bodySHA256,status:original.status,location:original.headers.location??null,text:null}}const pattern=kind==='stylesheet'?/^text\/css(?:;|$)/i:kind==='html'?/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i:/^(?:application|text)\/(?:x-)?(?:java|ecma)script(?:;|$)/i
   need((kind==='json'?/^application\/json(?:;|$)/i:pattern).test(mime),'original native MIME changed');const text=new TextDecoder('utf8',{fatal:true}).decode(bytes);check();return {text,sha256:receipt.bodySHA256,status:original.status,location:original.headers.location??null}
  }catch(error){caller?.throwIfAborted();if(observedHTTPError)throw observedHTTPError;check();throw error}
  finally{if(receipt)receipt.completedAt=new Date().toISOString();inFlight=false}
 }}
}

// Opaque entry tokens carry the earliest source clock across public dispatch and
// direct native entry without reading caller options or exposing a mutable time.
const entryStarts=new WeakMap()
export function beginCurrentDeadline(){const started=performance.now(),entry=Object.freeze({});entryStarts.set(entry,started);return entry}
export function captureEntryOptions(options,entry,{maxSourceMs=180000,defaults={}}={}){
 const started=entryStarts.get(entry);let caller,sourceMs=120000
 const check=()=>{caller?.throwIfAborted();if(performance.now()-started>=sourceMs)throw new DOMException(SOURCE+' source deadline exceeded','TimeoutError')}
 try{
  caller=options.signal;check();if(caller===undefined){caller=defaults.signal;check()}const result={signal:caller}
  for(const key of['sourceTimeoutMs','requestTimeoutMs','requestIntervalMs','fetchText','fetchPage','fetchJson','fetchImpl','now']){
   check();let value=options[key];check();if(value===undefined){value=defaults[key];check()}
   if(key==='sourceTimeoutMs'){sourceMs=value??120000;need(Number.isSafeInteger(sourceMs)&&sourceMs>0&&sourceMs<=maxSourceMs,'invalid native source budget')}
   check();result[key]=value
  }
  return result
 }catch(error){caller?.throwIfAborted();throw error}
}
export function checkCurrentEntry(entry,sourceMs,caller){caller?.throwIfAborted();if(performance.now()-entryStarts.get(entry)>=sourceMs)throw new DOMException(SOURCE+' source deadline exceeded','TimeoutError')}
function currentOptions(options){
 let caller
 try{
  caller=options.signal;caller?.throwIfAborted()
  return{caller,sourceMs:options.sourceTimeoutMs??120000,requestMs:options.requestTimeoutMs??15000,interval:options.requestIntervalMs??1100,
   legacy:[options.fetchPage,options.probeUrl,options.fetchText,options.fetchBrowserText,options.fetchProtocolTolerantText,options.fetchJson,options.fetchBrowserJson],fetchImpl:options.fetchImpl}
 }catch(error){caller?.throwIfAborted();throw error}
}
function checkRequest(caller,check,signal,started,timeout){
 caller?.throwIfAborted();check();signal.throwIfAborted()
 if(performance.now()-started>=timeout)throw new DOMException(SOURCE+' request deadline exceeded','TimeoutError')
}

function readResponseMetadata(response,receipt,requested,check,caller,latch){
 try{
  const status=response.status;check();receipt.status=status
  const url=response.url;check();receipt.finalURL=url
  const headers=new Headers(response.headers);check();receipt.headers=Object.fromEntries(headers)
  return{status,url,headers,body:null}
 }catch(cause){
  caller?.throwIfAborted()
  const status=receipt.status
  if(!Number.isInteger(status)||status===200)throw cause
  const mismatch=receipt.finalURL!==undefined&&receipt.finalURL!==requested
  const blocked=[401,402,403,406,407,429,451].includes(status),unavailable=blocked||status===202||status>=500&&status<=599
  const error=Object.assign(new Error(SOURCE+' current native read: HTTP '+status+'; remaining response metadata unavailable',{cause}),{
   status,httpStatus:status,requestedUrl:requested,responseUrl:receipt.finalURL??null,metadataComplete:false,
   abortRetries:true,softFailure:!mismatch&&unavailable,upstreamOutage:!mismatch&&unavailable,
   failureKind:mismatch||!unavailable?'parser_or_contract_error':blocked?'blocked_or_access_denied':status===202?'upstream_response_pending':'network_or_timeout',
   lifecycleCleanupAllowed:false,sourceScopeComplete:false,
  })
  latch(error);throw error
 }
}

