import {types} from 'node:util'
import {waitCurrentValue} from './currentAwait20261220.js'

const maxBytes=16*1024*1024,typedArray=Object.getPrototypeOf(Uint8Array.prototype)
const intrinsic=name=>Object.getOwnPropertyDescriptor(typedArray,name).get
const byteLength=intrinsic('byteLength'),byteOffset=intrinsic('byteOffset'),arrayBuffer=intrinsic('buffer')
const ignore=operation=>{try{Promise.resolve(operation()).catch(()=>{})}catch{/* Best-effort cleanup preserves the primary failure. */}}
const dataMethod=(value,key)=>{
 for(let at=value;at&&(typeof at==='object'||typeof at==='function');at=Object.getPrototypeOf(at)){
  const descriptor=Object.getOwnPropertyDescriptor(at,key)
  if(descriptor)return typeof descriptor.value==='function'?descriptor.value:null
 }
 return null
}

// Admission and proof that a query is a public read belong to the source
// profile. This primitive preserves the declared method in every transport.
export async function boundedDeclaredPublicRead(url,{fetchImpl,signal,overflowError,request={method:'GET'},timeoutMs=15000}){
 if(!request||!['GET','POST'].includes(request.method)||Object.keys(request).some(key=>!['method','body'].includes(key))||
  (request.method==='GET'?request.body!==undefined:typeof request.body!=='string'||Buffer.byteLength(request.body)>1024||!request.body))throw TypeError('Invalid declared public read descriptor')
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>60000)throw RangeError('Invalid declared public read deadline')
 const method=request.method,body=request.body,started=performance.now(),canceled=new WeakSet(),released=new WeakSet()
 let response,reader,timeoutReason
 const callerSignal=signal,deadline=new AbortController()
 const expired=()=>timeoutReason??=new DOMException('The operation was aborted due to timeout','TimeoutError')
 const timer=setTimeout(()=>deadline.abort(expired()),timeoutMs)
 signal=callerSignal?AbortSignal.any([callerSignal,deadline.signal]):deadline.signal
 const check=()=>{callerSignal?.throwIfAborted();if(performance.now()-started>=timeoutMs&&!deadline.signal.aborted)deadline.abort(expired());signal.throwIfAborted()}
 const release=value=>{if(!value||released.has(value))return;released.add(value);ignore(()=>value.releaseLock())}
 const cancelReader=(value,reason)=>{
  if(!value)return false
  if(canceled.has(value))return true
  let cancel
  try{cancel=value.cancel}catch{return false}
  if(typeof cancel!=='function')return false
  canceled.add(value);ignore(()=>Reflect.apply(cancel,value,[reason]));release(value);return true
 }
 const cancelResponse=(value,reason)=>ignore(()=>{const body=value?.body;if(!body||canceled.has(body))return;canceled.add(body);return body.cancel(reason)})
 const wait=(operation,disposeLate)=>waitCurrentValue(operation,{check,signal,disposeLate})
 try{
  const {value:ownedResponse}=await wait(()=>fetchImpl(url,{method,redirect:'manual',signal,
   ...(method==='POST'?{body}:{}),headers:{Accept:'text/html,application/json,*/*;q=0.5','User-Agent':'Mozilla/5.0 (compatible; Jobverify scraper)',
    ...(method==='POST'?{'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8','X-Requested-With':'XMLHttpRequest'}:{})}}),value=>cancelResponse(value.response))
  // The source transport boxes its checked Response to prevent an async return
  // from re-reading an adapter-owned then getter outside its original budget.
  response=ownedResponse.response
  check();const chunks=[];let size=0
  const streamBody=response.body;check()
  if(streamBody!==null){
   ;({value:reader}=await wait(()=>{const getReader=streamBody.getReader;check();return Reflect.apply(getReader,streamBody,[])},(value,reason)=>{
    // An unresolved adapter is not the delivered reader. Keep the original
    // body owner until acquisition fulfills; dispose distinct real late-reader
    // candidates without allowing an intermediate thenable to replace it.
    if(dataMethod(value,'read')&&dataMethod(value,'cancel'))cancelReader(value,reason)
   }))
   for(;;){
    const {value:chunk}=await wait(()=>{const read=reader.read;check();return Reflect.apply(read,reader,[])})
    const done=chunk.done;check();if(done)break
    const value=chunk.value;check()
    if(!types.isUint8Array(value))throw TypeError('Native response chunk must be a Uint8Array')
    const length=byteLength.call(value);if(length>maxBytes-size)throw overflowError
    check();chunks.push(Buffer.from(new Uint8Array(arrayBuffer.call(value),byteOffset.call(value),length)));size+=length;check()
   }
  }
  check();const bytes=Buffer.concat(chunks,size)
  const status=response.status;check()
  const responseURL=response.url;check()
  const responseHeaders=response.headers;check()
  const headers=Object.fromEntries(responseHeaders);check()
  const page={status,url:responseURL,headers,bodyBase64:bytes.toString('base64')}
  check();return page
 }catch(error){if(!cancelReader(reader,error))cancelResponse(response,error);throw error}
 finally{clearTimeout(timer);release(reader)}
}
