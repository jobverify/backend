import {createHash} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {types} from 'node:util'
import {requireNativeHttpResponse} from '../../scraper-support/shared/nativeHttpResponse.js'
import {disposeResponseBody} from '../../scraper-support/shared/responseBodyDisposal.js'
import {isHttpAccessChallenge} from '../../scraper-support/utils/fetch.js'
import {firstPartyFailure} from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
const SOURCE='kaizeninstitute'
export const need=(ok,message)=>{if(!ok)throw firstPartyFailure(SOURCE,message)}
export const sha=b=>createHash('sha256').update(b).digest('hex')
export function createCurrentReader(options,admitted,{redirects={},maxReads=100,roleURL=()=>false,entry}={}){
 const started=entryStarts.get(entry)??performance.now(),{caller,sourceMs,requestMs,interval,legacy,fetchImpl}=currentOptions(options,started)
 caller?.throwIfAborted();need(!legacy.some(Boolean),'unsupported metadata-free legacy callback')
 need(Number.isSafeInteger(sourceMs)&&sourceMs>0&&sourceMs<=180000&&Number.isSafeInteger(requestMs)&&requestMs>0&&requestMs<=15000&&Number.isSafeInteger(interval)&&interval>=0&&interval<=5000&&(fetchImpl||interval>=500),'invalid native request bounds')
 const allowed=new Map(admitted),owner=new AbortController(),expired=new DOMException(SOURCE+' source deadline exceeded','TimeoutError'),timer=setTimeout(()=>owner.abort(expired),Math.max(0,sourceMs-(performance.now()-started))),signal=caller?AbortSignal.any([caller,owner.signal]):owner.signal,receipts=[]
 let next=0,total=0,inFlight=false
 const check=()=>{caller?.throwIfAborted();if(performance.now()-started>=sourceMs&&!owner.signal.aborted)owner.abort(expired);signal.throwIfAborted()};try{check()}catch(error){clearTimeout(timer);owner.abort();throw error}
 return {check,waitFor:operation=>waitForCurrent(operation,signal,check),allowNativeDetail(url){check();need(roleURL(url),'unbound native detail URL');allowed.set(url,'html')},close({checkCompletion=false}={}){clearTimeout(timer);owner.abort();caller?.throwIfAborted();if(checkCompletion&&performance.now()-started>=sourceMs)throw expired},stats:()=>({requests:receipts.length,decodedBytes:total,sourceTimeoutMs:sourceMs,requestTimeoutMs:requestMs,requestIntervalMs:interval,receipts:structuredClone(receipts)}),async read(url){
  check();need(allowed.has(url)&&!inFlight&&receipts.length<maxReads,'unbound/concurrent/excessive native read');inFlight=true
  let receipt,observedHTTPError,requestStarted,metadataTextAdapter=false
  try{
   if(next>performance.now())try{await delay(next-performance.now(),undefined,{signal})}catch(error){check();throw error}
   check();next=performance.now()+interval;receipt={requestedURL:url,method:'GET',requestedAt:new Date().toISOString(),bodyComplete:false};receipts.push(receipt)
   requestStarted=performance.now();const original=await boundedDeclaredPublicRead(url,{signal,checkSource:check,timeoutMs:Math.min(requestMs,Math.max(1,Math.floor(sourceMs-(performance.now()-started)))),overflowError:firstPartyFailure(SOURCE,'original native16MiB byte ceiling exceeded'),fetchImpl:async(requested,init)=>{
    checkRequest(caller,check,init.signal,requestStarted,requestMs);const response=await(fetchImpl??globalThis.fetch)(requested,{...init,headers:{...init.headers,'Accept-Encoding':'identity'},credentials:'omit',cache:'no-store'})
    try{
     checkRequest(caller,check,init.signal,requestStarted,requestMs);const metadata=readResponseMetadata(response,requested,receipt,()=>checkRequest(caller,check,init.signal,requestStarted,requestMs));checkRequest(caller,check,init.signal,requestStarted,requestMs)
     if(redirects[requested]&&metadata.status===redirects[requested].status&&!isHttpAccessChallenge(metadata)){
      need(metadata.url===requested&&metadata.headers.get('location')===redirects[requested].target,'exact own native redirect changed')
     }else try{await requireNativeHttpResponse(metadata,requested,{context:SOURCE+' current native read',signal:init.signal,callerSignal:caller??null})}catch(error){observedHTTPError=error;throw error}
     const body=response.body;checkRequest(caller,check,init.signal,requestStarted,requestMs);let textCapability;if(body===undefined){textCapability=response.text;checkRequest(caller,check,init.signal,requestStarted,requestMs)}if(body===undefined&&typeof textCapability==='function'){
      metadataTextAdapter=true
      // Faithful established metadata-bearing text adapters remain supported.
      // The original text method is called lazily under the owned body wait;
      // no body/headers/status are inferred from historical fixtures.
      let finished=false,cancelled=false
      return{status:metadata.status,url:metadata.url,headers:metadata.headers,body:{getReader(){return{async read(){if(finished||cancelled)return{done:true};const textMethod=response.text;checkRequest(caller,check,init.signal,requestStarted,requestMs);const text=await Reflect.apply(textMethod,response,[]);checkRequest(caller,check,init.signal,requestStarted,requestMs);need(typeof text==='string'&&Buffer.byteLength(text)<=16*1024*1024,'invalid or oversized metadata-bearing text body');finished=true;return{done:false,value:Buffer.from(text)}},cancel(){cancelled=true},releaseLock(){}}},cancel(){cancelled=true}}}
     }
     return{status:metadata.status,url:metadata.url,headers:metadata.headers,body}
    }catch(error){if(admittedMetadataFailures.has(error))observedHTTPError=error;disposeResponseBody(response,{bestEffort:true}).catch(()=>{});throw error}
   }})
   check();const bytes=Buffer.from(original.bodyBase64,'base64');total+=bytes.length;Object.assign(receipt,{bodyComplete:true,bodyBytes:bytes.length,bodySHA256:sha(bytes)})
   need(total<=32*1024*1024,'aggregate native32MiB byte ceiling exceeded')
   const kind=allowed.get(url),mime=original.headers['content-type']??'';if(kind==='binary'){need(/^application\/javascript(?:;|$)/i.test(mime),'original declared native binary MIME changed');return {bytes,sha256:receipt.bodySHA256,status:original.status,location:original.headers.location??null,text:null}}const pattern=kind==='stylesheet'?/^text\/css(?:;|$)/i:kind==='html'||kind==='metadata-probe'?/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i:/^(?:application|text)\/(?:x-)?(?:java|ecma)script(?:;|$)/i
   need(pattern.test(mime)||(kind==='metadata-probe'&&!mime),'original native MIME changed');const text=new TextDecoder('utf8',{fatal:true}).decode(bytes);check();return {text,sha256:receipt.bodySHA256,status:original.status,location:original.headers.location??null,mime,metadataTextAdapter,original}
  }catch(error){caller?.throwIfAborted();if(observedHTTPError)throw observedHTTPError;check();throw error}
  finally{if(receipt)receipt.completedAt=new Date().toISOString();inFlight=false}
 }}
}

// Opaque entry tokens carry the earliest source clock across public dispatch and
// direct native entry without reading caller options or exposing a mutable time.
const entryStarts=new WeakMap()
export function beginCurrentDeadline(){const started=performance.now(),entry=Object.freeze({});entryStarts.set(entry,started);return entry}
function currentOptions(options,started){
 let caller,sourceMs
 try{
  caller=options.signal;caller?.throwIfAborted()
  const checkKnown=()=>{if(sourceMs!==undefined)checkSourceBudget(started,sourceMs,caller)},take=key=>{checkKnown();let value;try{value=options[key]}catch(error){caller?.throwIfAborted();checkKnown();throw error}caller?.throwIfAborted();if(key==='sourceTimeoutMs')sourceMs=value??120000;checkKnown();return value}
  return{caller,sourceMs:take('sourceTimeoutMs')??120000,requestMs:take('requestTimeoutMs')??15000,interval:take('requestIntervalMs')??1100,
   legacy:['fetchPage','probeUrl','fetchText','fetchBrowserText','fetchProtocolTolerantText','fetchJson','fetchBrowserJson'].map(take),fetchImpl:take('fetchImpl')}
 }catch(error){caller?.throwIfAborted();throw error}
}
function checkRequest(caller,check,signal,started,timeout){
 caller?.throwIfAborted();check();signal.throwIfAborted()
 if(performance.now()-started>=timeout)throw new DOMException(SOURCE+' request deadline exceeded','TimeoutError')
}

function checkSourceBudget(started,sourceMs,caller){
 caller?.throwIfAborted()
 need(Number.isSafeInteger(sourceMs)&&sourceMs>0&&sourceMs<=180000,'invalid native request bounds')
 if(performance.now()-started>=sourceMs)throw new DOMException(SOURCE+' source deadline exceeded','TimeoutError')
}
export function checkCapturedSourceBudget(entry,sourceMs,caller){checkSourceBudget(entryStarts.get(entry)??performance.now(),sourceMs,caller)}

const admittedMetadataFailures=new WeakSet(),blockedStatuses=new Set([401,402,403,406,407,429,451])
function incompleteHTTP(status,requested,receipt,stage,cause,identityMismatch=false){
 const blocked=blockedStatuses.has(status),unavailable=blocked||status===202||status>=500&&status<=599
 if(!identityMismatch&&!unavailable)return null
 const error=Object.assign(new Error(SOURCE+' current native read: HTTP '+status+'; '+stage+' metadata unavailable'+(identityMismatch?'; response URL mismatch':'')),{
  status,httpStatus:status,requestedUrl:requested,softFailure:!identityMismatch,upstreamOutage:!identityMismatch,
  failureKind:identityMismatch?'parser_or_contract_error':blocked?'blocked_or_access_denied':status===202?'upstream_response_pending':'network_or_timeout',
  abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false,responseMetadataIncomplete:true,responseIdentityQualified:false,metadataFailureStage:stage,
 })
 if(Object.hasOwn(receipt,'finalURL'))error.responseUrl=receipt.finalURL
 if(stage!=='identity')Object.defineProperty(error,'cause',{value:cause,configurable:true,writable:true})
 admittedMetadataFailures.add(error);return error
}
function readResponseMetadata(response,requested,receipt,check){
 let status,url,headers,stage='status'
 try{
  check();status=response.status;receipt.status=status;check()
  stage='url';url=response.url;receipt.finalURL=url;check()
  if(url!==requested)throw incompleteHTTP(status,requested,receipt,'identity',undefined,true)
  stage='headers';headers=new Headers(response.headers);receipt.headers=Object.fromEntries(headers);check()
  return{status,url,headers,body:null}
 }catch(error){
  // An explicit timely identity conflict is already primary. Other metadata
  // faults qualify a known physical denial only while both clocks still hold.
  if(admittedMetadataFailures.has(error))throw error
  check();receipt.metadataFailureStage=stage
  throw incompleteHTTP(status,requested,receipt,stage,error)??error
 }
}
function waitForCurrent(operation,signal,check){
 return new Promise((resolve,reject)=>{
  let settled=false
  const seen=new WeakSet(),finish=(failed,value)=>{if(settled)return;settled=true;signal.removeEventListener('abort',abort);try{check()}catch(error){reject(error);return}if(failed)reject(value);else resolve()},abort=()=>finish(true,signal.reason)
  const adopt=value=>{
   if(settled)return
   try{
    check()
    if(value!==null&&(typeof value==='object'||typeof value==='function')){
     const then=value.then;check()
     if(typeof then==='function'){
      if(seen.has(value))throw TypeError('Audit observer thenable cycle')
      seen.add(value);let called=false
      try{Reflect.apply(then,value,[next=>{if(called)return;called=true;adopt(next)},error=>{if(called)return;called=true;finish(true,error)}]);check()}catch(error){if(!called){called=true;finish(true,error)}}
      return
     }
    }
    finish(false)
   }catch(error){finish(true,error)}
  }
  try{check();signal.addEventListener('abort',abort,{once:true});check();const value=operation();check();adopt(value)}catch(error){finish(true,error)}
 })
}

// Source-owned copy of the bounded declared-read primitive. It additionally
// checks the original absolute source clock at every acquisition/body boundary;
// the shared helper and its other consumers remain unchanged.
const maxBytes=16*1024*1024,typedArray=Object.getPrototypeOf(Uint8Array.prototype)
const intrinsic=name=>Object.getOwnPropertyDescriptor(typedArray,name).get
const byteLength=intrinsic('byteLength'),byteOffset=intrinsic('byteOffset'),arrayBuffer=intrinsic('buffer')
const ignore=operation=>{try{Promise.resolve(operation()).catch(()=>{})}catch{/* owned best-effort cleanup */}}
async function boundedDeclaredPublicRead(url,{fetchImpl,signal,checkSource,overflowError,request={method:'GET'},timeoutMs=15000}){
 if(!request||request.method!=='GET'||Object.keys(request).some(key=>key!=='method')||request.body!==undefined)throw TypeError('Invalid declared public read descriptor')
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>60000)throw RangeError('Invalid declared public read deadline')
 const started=performance.now(),canceled=new WeakSet(),released=new WeakSet()
 let response,reader,timeoutReason
 const callerSignal=signal,deadline=new AbortController(),expired=()=>timeoutReason??=new DOMException('The operation was aborted due to timeout','TimeoutError'),timer=setTimeout(()=>deadline.abort(expired()),timeoutMs)
 signal=callerSignal?AbortSignal.any([callerSignal,deadline.signal]):deadline.signal
 const check=()=>{checkSource();callerSignal?.throwIfAborted();if(performance.now()-started>=timeoutMs&&!deadline.signal.aborted)deadline.abort(expired());signal.throwIfAborted()}
 const release=value=>{if(!value||released.has(value))return;released.add(value);ignore(()=>value.releaseLock())}
 const cancelReader=(value,reason)=>{if(!value||canceled.has(value))return;canceled.add(value);ignore(()=>value.cancel(reason));release(value)}
 const cancelResponse=(value,reason)=>ignore(()=>{const body=value?.body;if(!body||canceled.has(body))return;canceled.add(body);return body.cancel(reason)})
 // Resolve only a source-owned box: Promise resolution must never re-read a
 // publisher then getter after its absolute source/request check.
 const wait=(operation,disposeLate)=>new Promise((resolve,reject)=>{
  let settled=false,failure
  const seen=new WeakSet(),detach=()=>signal.removeEventListener('abort',aborted),fail=reason=>{if(settled)return;try{check()}catch(error){reason=error}settled=true;failure=reason;detach();reject(reason)},aborted=()=>fail(signal.reason)
  const discard=(value,reason)=>{if(disposeLate)ignore(()=>disposeLate(value,reason))}
  const adopt=value=>{
   // Native promises may already own a fulfilled resource. Observe them only
   // through the intrinsic method so even an expired wait disposes that owner.
   if(types.isPromise(value)){Promise.prototype.then.call(value,adopt,fail);try{check()}catch(error){fail(error)}return}
   if(settled){discard(value,failure);return}
   try{
    check()
    if(value!==null&&(typeof value==='object'||typeof value==='function')){
     const then=value.then;check()
     if(typeof then==='function'){
      if(seen.has(value))throw TypeError('Native read thenable cycle')
      seen.add(value);let called=false
      try{Reflect.apply(then,value,[next=>{if(called)return;called=true;adopt(next)},error=>{if(called)return;called=true;fail(error)}]);check()}catch(error){fail(error)}
      return
     }
    }
    check();settled=true;detach();resolve(Object.assign(Object.create(null),{value}))
   }catch(error){fail(error);discard(value,failure)}
  }
  signal.addEventListener('abort',aborted,{once:true})
  try{check();adopt(operation())}catch(error){fail(error)}
 })
 try{
  response=(await wait(()=>fetchImpl(url,{method:'GET',redirect:'manual',signal,headers:{Accept:'text/html,application/json,*/*;q=0.5','User-Agent':'Mozilla/5.0 (compatible; Jobverify scraper)'}}),cancelResponse)).value
  check();const chunks=[];let size=0
  const body=response.body;check()
  if(body!==null){
   const disposeAcquired=(value,reason)=>{if(value&&typeof value.cancel==='function'){reader=value;cancelReader(value,reason)}else cancelResponse(response,reason)}
   reader=(await wait(()=>{
    const getReader=body.getReader;check()
    const acquired=Reflect.apply(getReader,body,[])
    try{check()}catch(error){if(types.isPromise(acquired))Promise.prototype.then.call(acquired,value=>disposeAcquired(value,error),()=>{});else disposeAcquired(acquired,error);throw error}
    return acquired
   },disposeAcquired)).value
   for(;;){
    const result=(await wait(()=>{const read=reader.read;check();const result=Reflect.apply(read,reader,[]);check();return result})).value
    check();const done=result.done;check();if(done)break
    const value=result.value;check()
    if(!types.isUint8Array(value))throw TypeError('Native response chunk must be a Uint8Array')
    const length=byteLength.call(value);if(length>maxBytes-size)throw overflowError
    check();chunks.push(Buffer.from(new Uint8Array(arrayBuffer.call(value),byteOffset.call(value),length)));size+=length;check()
   }
  }
  check();const bytes=Buffer.concat(chunks,size),page={status:response.status,url:response.url,headers:Object.fromEntries(response.headers),bodyBase64:bytes.toString('base64')}
  check();return page
 }catch(error){if(reader)cancelReader(reader,error);else cancelResponse(response,error);throw error}
 finally{clearTimeout(timer);release(reader)}
}

