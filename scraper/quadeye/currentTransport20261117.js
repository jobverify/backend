import {createHash} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {requireNativeHttpResponse} from '../../scraper-support/shared/nativeHttpResponse.js'
import {disposeResponseBody,disposeResponseReader} from '../../scraper-support/shared/responseBodyDisposal.js'

export function currentQuadeyeTransport({allowedURL,fetchImpl=globalThis.fetch,signal:callerSignal,requestIntervalMs=1000,timeoutMs=180000}={}){
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>180000||!Number.isSafeInteger(requestIntervalMs)||requestIntervalMs<0
  ||requestIntervalMs<1000&&fetchImpl===globalThis.fetch)throw Error('Quadeye current invalid native transport limits')
 const started=performance.now(),deadlineReason=Error('Quadeye current source deadline exceeded')
 const owner=new AbortController(),timer=setTimeout(()=>owner.abort(deadlineReason),timeoutMs)
 const signal=callerSignal?AbortSignal.any([callerSignal,owner.signal]):owner.signal,prior=new Map(),receipts=[]
 const check=()=>{callerSignal?.throwIfAborted();if(performance.now()-started>=timeoutMs&&!owner.signal.aborted)owner.abort(deadlineReason);signal.throwIfAborted()}
 let count=0,total=0
 const race=async(pending,requestSignal)=>{
  let listener
  try{return await Promise.race([pending,new Promise((_,reject)=>{listener=()=>reject(requestSignal.reason)
   requestSignal.addEventListener('abort',listener,{once:true});if(requestSignal.aborted)listener()})])}
  finally{if(listener)requestSignal.removeEventListener('abort',listener)}
 }
 return {signal,receipts,check,close(){clearTimeout(timer);owner.abort()},async read(url,kind='html'){
  check()
  if(!allowedURL(url)||++count>140)throw Error('Quadeye current request outside declared native contract')
  const wait=requestIntervalMs-(Date.now()-(prior.get(new URL(url).origin)||0))
  if(wait>0){try{await delay(wait,undefined,{signal})}catch(error){check();throw error}}
  check();prior.set(new URL(url).origin,Date.now())
  const requestSignal=AbortSignal.any([signal,AbortSignal.timeout(20000)]),requestedAt=new Date().toISOString()
  let response,reader,complete=false,observedHTTPError,hasObservedHTTPError=false
  const pending=Promise.resolve().then(()=>fetchImpl(url,{method:'GET',redirect:'manual',credentials:'omit',signal:requestSignal,
   headers:{Accept:kind==='json'?'application/json':kind==='js'?'application/javascript':kind==='css'?'text/css':'text/html,application/xhtml+xml'}}))
  pending.then(value=>{if(!response&&requestSignal.aborted)disposeResponseBody(value,{bestEffort:true,reason:requestSignal.reason}).catch(()=>{})},()=>{})
  try{
   response=await race(pending,requestSignal)
   check();requestSignal.throwIfAborted()
   const status=response.status,observedURL=response.url,providedHeaders=response.headers
   const headers=typeof providedHeaders?.get==='function'?providedHeaders:new Headers(providedHeaders??{})
   try{await requireNativeHttpResponse({status,url:observedURL,headers,body:null},url,{context:'Quadeye current native read',signal:requestSignal,callerSignal:callerSignal??null})}
   catch(error){observedHTTPError=error;hasObservedHTTPError=true;throw error}
   check();requestSignal.throwIfAborted()
   const mime=headers.get('content-type')||'',pattern={json:/(?:application|text)\/(?:[\w.+-]*\+)?json\b/i,
    html:/text\/html|application\/xhtml\+xml/i,js:/(?:application|text)\/(?:x-)?(?:java|ecma)script/i,css:/text\/css/i}[kind]
   if(!pattern?.test(mime)||!response.body)throw Error('Quadeye current native MIME/body contract changed')
   reader=response.body.getReader();check();requestSignal.throwIfAborted();const chunks=[];let bytes=0
   for(;;){check();requestSignal.throwIfAborted();const part=await race(reader.read(),requestSignal);check();requestSignal.throwIfAborted();if(part.done){complete=true;break}
    bytes+=part.value.byteLength;total+=part.value.byteLength;if(bytes>2000000||total>16000000)throw Error('Quadeye current native byte bound exceeded');chunks.push(Buffer.from(part.value))}
   const body=Buffer.concat(chunks,bytes),text=new TextDecoder('utf-8',{fatal:true}).decode(body),receipt={url,status,
    bodyBytes:bytes,bodySHA256:createHash('sha256').update(body).digest('hex'),requestedAt,completedAt:new Date().toISOString()}
   const result={...receipt,text,...(kind==='json'?{value:JSON.parse(text)}:{})}
   check();requestSignal.throwIfAborted();receipts.push(receipt)
   return result
  }catch(error){
   let cleanup
   if(reader&&!complete){
    const ownedReader=reader;reader=null
    cleanup=disposeResponseReader(ownedReader,{bestEffort:true,reason:error}).finally(()=>{try{ownedReader.releaseLock()}catch{}})
   }else if(!reader&&response&&!complete)cleanup=disposeResponseBody(response,{bestEffort:true,reason:error})
   if(callerSignal?.aborted){cleanup?.catch(()=>{});callerSignal.throwIfAborted()}
   if(requestSignal.aborted)cleanup?.catch(()=>{})
   else if(cleanup){try{await race(cleanup,requestSignal)}catch{callerSignal?.throwIfAborted();if(hasObservedHTTPError)throw observedHTTPError;check();requestSignal.throwIfAborted()}}
   callerSignal?.throwIfAborted();if(hasObservedHTTPError)throw observedHTTPError
   check();requestSignal.throwIfAborted()
   throw error
  }finally{try{reader?.releaseLock()}catch{}}
 }}
}
