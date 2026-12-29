import{setTimeout as delay}from'node:timers/promises'
import{disposeResponseBody,disposeResponseReader}from'../../scraper-support/shared/responseBodyDisposal.js'
import{isHttpAccessChallenge}from'../../scraper-support/utils/fetch.js'

// Source-owned lifetime for transport, streamed entities and caller callbacks.
// A visible HTTP denial always stops before body consumption; no retry exists.
export function olaPublicReader({fetchImpl=globalThis.fetch,signal:callerSignal,timeoutMs=240000,requestIntervalMs=1000}={},started=performance.now()){
 const owner=new AbortController(),reason=Error('Ola bounded source deadline exceeded'),timer=setTimeout(()=>owner.abort(reason),Math.max(0,timeoutMs-(performance.now()-started))),signal=callerSignal?AbortSignal.any([callerSignal,owner.signal]):owner.signal,prior=new Map()
 let requests=0,bytesRead=0
 const check=()=>{callerSignal?.throwIfAborted();if(performance.now()-started>=timeoutMs&&!owner.signal.aborted)owner.abort(reason);signal.throwIfAborted()}
 const own=async(operation,active=signal)=>{let listener;try{check();const pending=Promise.resolve().then(()=>{check();return operation()});const value=await Promise.race([pending,new Promise((_,reject)=>{listener=()=>reject(active.reason);active.addEventListener('abort',listener,{once:true});if(active.aborted)listener()})]);check();active.throwIfAborted();return value}catch(error){callerSignal?.throwIfAborted();check();throw error}finally{if(listener)active.removeEventListener('abort',listener)}}
 const http=status=>Object.assign(Error('Ola public HTTP '+status+'; stopped without retry'),{code:'OLA_PUBLIC_HTTP',status,httpStatus:status,abortRetries:true,softFailure:true,upstreamOutage:true,failureKind:[401,403,429].includes(status)?'public_access_denied':'network_or_timeout'})
 const challenge=status=>Object.assign(http(status),{message:'Ola public access challenge; stopped without retry',failureKind:'public_access_denied',accessChallenge:true})
 return{signal,check,own,close(){clearTimeout(timer);owner.abort()},async read(url,init,{mime}={}){
  check();if(++requests>256)throw Error('Ola public request bound exceeded')
  const origin=new URL(url).origin,wait=requestIntervalMs-(performance.now()-(prior.get(origin)??-Infinity));if(wait>0)await own(()=>delay(wait,undefined,{signal}));check();prior.set(origin,performance.now())
  const requestSignal=AbortSignal.any([signal,AbortSignal.timeout(25000)]);let response,reader,complete=false,knownHTTP=null,claimed=false
  const pending=Promise.resolve().then(()=>{check();return fetchImpl(url,{...init,signal:requestSignal,redirect:'manual',credentials:'omit'})})
  pending.then(value=>{try{if(isHttpAccessChallenge(value))knownHTTP=challenge(value.status);else if(Number.isInteger(value.status)&&value.status!==200)knownHTTP=http(value.status)}catch{/* Preserve the primary transport failure if metadata access itself fails. */};if(!claimed&&requestSignal.aborted)disposeResponseBody(value,{bestEffort:true}).catch(()=>{})},()=>{})
  try{
   response=await own(()=>pending,requestSignal);claimed=true;callerSignal?.throwIfAborted()
   const status=response.status;if(isHttpAccessChallenge(response))throw challenge(status);if(status!==200)throw http(status);check()
   const finalUrl=response.url||response.finalUrl,contentType=response.headers?.get?.('content-type')||response.contentType||null
   if(finalUrl!==url)throw Error('Ola native source: public response redirect changed')
   if(!contentType||mime&&!mime.test(contentType))throw Error('Ola native source: public response MIME changed')
   const chunks=[];let bytes=0,text
   if(typeof response.body==='string'){text=response.body;bytes=Buffer.byteLength(text)}
   else if(response.body?.getReader){reader=response.body.getReader();for(;;){const part=await own(()=>reader.read(),requestSignal);if(part.done){complete=true;break}bytes+=part.value.byteLength;if(bytes>15000000||bytesRead+bytes>64000000)throw Error('Ola public response byte bound exceeded');chunks.push(Buffer.from(part.value))}text=Buffer.concat(chunks,bytes).toString('utf8')}
   else{text=await own(()=>response.text(),requestSignal);bytes=Buffer.byteLength(text)}
   check();requestSignal.throwIfAborted();if(typeof text!=='string'||bytes>15000000||bytesRead+bytes>64000000)throw Error('Ola public response byte bound exceeded');bytesRead+=bytes
   return{text,status,finalUrl,contentType,originalBytes:bytes}
  }catch(error){callerSignal?.throwIfAborted();if(knownHTTP)throw knownHTTP;check();throw error}
  finally{if(reader){if(!complete)disposeResponseReader(reader,{bestEffort:true}).catch(()=>{});try{reader.releaseLock()}catch{/* Cleanup cannot replace a known HTTP or caller cancellation reason. */}}else if(response)disposeResponseBody(response,{bestEffort:true}).catch(()=>{})}
 }}
}
