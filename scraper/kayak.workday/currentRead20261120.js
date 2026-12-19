import {createHash} from 'node:crypto'
import {types} from 'node:util'
import {setTimeout as delay} from 'node:timers/promises'
import {boundedDeclaredPublicGet} from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import {firstPartyFailure} from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import {requireNativeHttpResponse} from '../../scraper-support/shared/nativeHttpResponse.js'
import {buildHttpError} from '../../scraper-support/utils/fetch.js'

const SOURCE='kayak',LIMITS={sourceTimeoutMs:180000,requestTimeoutMs:15000,maxRequests:16,maxEntityBytes:4*1024*1024,maxTotalBytes:20*1024*1024}
const fail=message=>firstPartyFailure(SOURCE,message),need=(ok,message)=>{if(!ok)throw fail(message)}
const ignore=operation=>{try{Promise.resolve(operation()).catch(()=>{})}catch{/* Disposal preserves the original failure. */}}
const byteLength=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Uint8Array.prototype),'byteLength').get
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const mimes={html:/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i,json:/^application\/json(?:;|$)/i,javascript:/^(?:text|application)\/(?:x-)?(?:java|ecma)script(?:;|$)/i,application:/^(?:text\/html|text\/plain|application\/json|application\/xhtml\+xml)(?:;|$)/i}
const siteCaptchaRedirect=(response,url)=>{
 if(response.status!==302||new URL(url).origin!=='https://www.kayak.co.in')return false
 const location=response.headers.get('location');if(!location)return false
 try{const target=new URL(location,url);return target.origin==='https://www.kayak.co.in'&&!target.username&&!target.password&&target.pathname==='/sitecaptcha.html'}catch{return false}
}

export function createCurrentReader(options,allowedURL){
 options.signal?.throwIfAborted();need(!options.fetchText&&!options.fetchJson&&!options.fetchPage,'original Response transport required')
 const limits=Object.fromEntries(Object.entries(LIMITS).map(([name,ceiling])=>{const value=options[name]??ceiling;need(Number.isSafeInteger(value)&&value>0&&value<=ceiling,'invalid '+name+' bound');return[name,value]}))
 const interval=options.requestIntervalMs??500;need(Number.isSafeInteger(interval)&&interval>=0&&interval<=5000&&(options.fetchImpl||interval>=500),'invalid native request spacing')
 const owner=new AbortController(),signal=options.signal?AbortSignal.any([options.signal,owner.signal]):owner.signal
 const timer=setTimeout(()=>owner.abort(new DOMException(SOURCE+' source deadline exceeded','TimeoutError')),limits.sourceTimeoutMs)
 const responses=[];let total=0,next=0,inFlight=false
 const check=()=>{options.signal?.throwIfAborted();signal.throwIfAborted()}
 return {check,close(){clearTimeout(timer);owner.abort()},stats:()=>({...limits,requestIntervalMs:interval,requests:responses.length,decodedBytes:total,originalResponses:structuredClone(responses)}),async read(url,{kind='html',phase='opening',allowedStatuses=[200]}={}){
  check();need(!inFlight&&responses.length<limits.maxRequests&&mimes[kind]&&allowedURL(url,kind),'unbound, concurrent or excessive native read');inFlight=true
  try{
   if(next>performance.now())try{await delay(next-performance.now(),undefined,{signal})}catch(error){check();throw error}
   check();next=performance.now()+interval
   const receipt={requestedUrl:url,phase,method:'GET',bodyComplete:false};responses.push(receipt)
   const page=await boundedDeclaredPublicGet(url,{signal,timeoutMs:limits.requestTimeoutMs,overflowError:fail('native streaming byte ceiling exceeded'),fetchImpl:async(requested,init)=>{
    let response
    try{
     response=await(options.fetchImpl??fetch)(requested,{...init,credentials:'omit',cache:'no-store'});check();init.signal.throwIfAborted()
     need(response&&typeof response.headers?.get==='function'&&response.url===url&&response.redirected===false,'original native HTTP identity or redirect metadata changed')
     Object.assign(receipt,{status:response.status,url:response.url,redirected:response.redirected,headers:Object.fromEntries(response.headers)})
     // This observed redirect is an access challenge, not a recruitment route.
     // Keep its real 302/Location metadata and stop before reading or following it.
     if(siteCaptchaRedirect(response,url)){
      const error=buildHttpError(response,url)
      error.message=SOURCE+' current read: HTTP '+response.status+' access challenge redirect to same-origin /sitecaptcha.html'
      Object.assign(error,{redirectLocation:response.headers.get('location'),responseHeaders:{...receipt.headers},contentType:response.headers.get('content-type'),accessChallenge:true,abortRetries:true,softFailure:true,upstreamOutage:true,failureKind:'blocked_or_access_denied',lifecycleCleanupAllowed:false,sourceScopeComplete:false,sourceListingComplete:false})
      throw error
     }
     if(response.status===200||!allowedStatuses.includes(response.status))await requireNativeHttpResponse({status:response.status,url:response.url,headers:response.headers,body:null},url,{context:SOURCE+' current read',signal:init.signal,callerSignal:options.signal??null})
     need(allowedStatuses.includes(response.status),'current native HTTP status requires review')
     need(mimes[kind].test(response.headers.get('content-type')??''),'native MIME changed')
     let entity=0;const body=response.body
     return {status:response.status,url:response.url,headers:response.headers,body:body===null?null:{cancel:reason=>body.cancel(reason),getReader(){const reader=body.getReader();return{async read(){check();init.signal.throwIfAborted();const chunk=await reader.read();check();init.signal.throwIfAborted();if(!chunk.done){need(types.isUint8Array(chunk.value),'native stream is not bytes');const size=byteLength.call(chunk.value);entity+=size;total+=size;need(entity<=limits.maxEntityBytes&&total<=limits.maxTotalBytes,'native entity or aggregate byte ceiling exceeded')}return chunk},cancel:reason=>reader.cancel(reason),releaseLock:()=>reader.releaseLock()}}}}
    }catch(error){ignore(()=>response?.body?.cancel(error));throw error}
   }})
   check();const bytes=Buffer.from(page.bodyBase64,'base64');Object.assign(receipt,{bodyComplete:true,bytes:bytes.length,sha256:digest(bytes)})
   const charset=page.headers['content-type']?.match(/charset\s*=\s*["']?([^;"'\s]+)/i)?.[1]??'utf-8'
   need(/^(?:utf-8|utf8|iso-8859-1|windows-1252)$/i.test(charset),'unsupported declared native encoding')
   const text=new TextDecoder(charset,{fatal:true}).decode(bytes);check();return {...page,text,sha256:receipt.sha256,redirected:false}
  }finally{inFlight=false}
 }}
}
