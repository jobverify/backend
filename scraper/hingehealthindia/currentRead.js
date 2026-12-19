import {types} from 'node:util'
import {requireNativeHttpResponse} from '../../scraper-support/shared/nativeHttpResponse.js'

const typedArray=Object.getPrototypeOf(Uint8Array.prototype),intrinsic=name=>Object.getOwnPropertyDescriptor(typedArray,name).get
const byteLength=intrinsic('byteLength'),byteOffset=intrinsic('byteOffset'),arrayBuffer=intrinsic('buffer')
const contract=message=>Object.assign(Error('Hinge Health India native inventory: '+message),{abortRetries:true,softFailure:false,failureKind:'parser_or_contract_error'})
const ignore=operation=>{try{Promise.resolve(operation()).catch(()=>{})}catch{/* Preserve the primary request failure. */}}

// Retain the historical metadata-bearing text adapters for offline fixtures.
// Real Response streams are read incrementally; no publisher body is synthesized.
export async function readCurrentHingeResponse(url,{fetchImpl,callerSignal,sourceSignal,checkSource,timeoutMs=20000,maxResponseBytes=4*1024*1024}){
 callerSignal?.throwIfAborted()
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>20000)throw RangeError('Invalid Hinge Health India request deadline')
 if(!Number.isSafeInteger(maxResponseBytes)||maxResponseBytes<1||maxResponseBytes>8*1024*1024)throw RangeError('Invalid Hinge Health India response byte ceiling')
 const maxBytes=maxResponseBytes
 const started=performance.now(),deadline=new AbortController(),expired=new DOMException('Hinge Health India public request deadline exceeded','TimeoutError')
 const timer=setTimeout(()=>deadline.abort(expired),timeoutMs),signal=AbortSignal.any([callerSignal,sourceSignal,deadline.signal].filter(Boolean))
 const canceled=new WeakSet(),released=new WeakSet()
 let response,reader,metadata,observedHTTPError
 const check=()=>{callerSignal?.throwIfAborted();checkSource?.();if(performance.now()-started>=timeoutMs&&!deadline.signal.aborted)deadline.abort(expired);signal.throwIfAborted()}
 const release=value=>{if(!value||released.has(value))return;released.add(value);ignore(()=>value.releaseLock())}
 const cancelReader=(value,reason)=>{if(!value||canceled.has(value))return;canceled.add(value);ignore(()=>value.cancel(reason));release(value)}
 const cancelResponse=(value,reason)=>ignore(()=>{const body=value?.body;if(!body||canceled.has(body))return;canceled.add(body);return body.cancel(reason)})
 const wait=(operation,disposeLate)=>new Promise((resolve,reject)=>{
  let settled=false,failure
  const detach=()=>signal.removeEventListener('abort',aborted)
  const rejectOnce=reason=>{if(!settled){settled=true;failure=reason;detach();reject(reason)}}
  const aborted=()=>rejectOnce(signal.reason)
  signal.addEventListener('abort',aborted,{once:true})
  try{check()}catch(error){rejectOnce(error);return}
  Promise.resolve().then(()=>{check();return operation()}).then(value=>{
   if(settled){if(disposeLate)ignore(()=>disposeLate(value,failure));return}
   try{check()}catch(error){rejectOnce(error);if(disposeLate)ignore(()=>disposeLate(value,error));return}
   settled=true;detach();resolve(value)
  },error=>{if(settled)return;try{check()}catch(expired){error=expired}rejectOnce(error)})
 })
 try{
  response=await wait(()=>fetchImpl(url,{method:'GET',redirect:'manual',credentials:'omit',signal,
   headers:{Accept:'application/json,text/html,application/javascript,text/css','User-Agent':'JobverifyScraper/1.0'}}),cancelResponse)
  check();metadata={status:response.status,url:response.url,headers:response.headers,body:null};check()
  // Both absolute clocks qualify physical metadata before admission. Record a
  // timely denial before owning real-body disposal; cleanup cannot demote it.
  try{await requireNativeHttpResponse(metadata,url,{context:'Hinge Health India public read',signal,callerSignal})}
  catch(error){check();observedHTTPError=error;throw error}
  check()
  if(response.redirected===true)throw contract('HTTP or redirect identity for '+url)
  const body=response.body
  if(body!=null){
   reader=await wait(()=>{
    const acquired=body.getReader()
    if(typeof acquired?.then==='function')return Promise.resolve(acquired).then(value=>{reader=value;return value})
    reader=acquired;return acquired
   },cancelReader)
   const chunks=[];let bytes=0
   for(;;){
    const item=await wait(()=>reader.read());if(item.done)break
    if(!types.isUint8Array(item.value))throw contract('native response chunk must be a Uint8Array')
    const length=byteLength.call(item.value)
    if(length>maxBytes-bytes)throw contract('original entity byte ceiling exceeded')
    const chunk=Buffer.from(new Uint8Array(arrayBuffer.call(item.value),byteOffset.call(item.value),length));bytes+=length
    chunks.push(chunk)
   }
   check();const text=new TextDecoder('utf8',{fatal:true}).decode(Buffer.concat(chunks,bytes))
   check();return{body:text,status:metadata.status,responseUrl:metadata.url}
  }
  if(body===null){check();return{body:'',status:metadata.status,responseUrl:metadata.url}}
  if(typeof response.text!=='function')throw contract('missing original public response body')
  const text=await wait(()=>response.text())
  if(typeof text!=='string'||Buffer.byteLength(text)>maxBytes)throw contract('original entity byte ceiling exceeded')
  check();return{body:text,status:metadata.status,responseUrl:metadata.url}
 }catch(error){
  if(reader)cancelReader(reader,error);else cancelResponse(response,error)
  callerSignal?.throwIfAborted()
  if(observedHTTPError)throw observedHTTPError
  check();throw error
 }finally{clearTimeout(timer);release(reader)}
}
