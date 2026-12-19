import {createHash} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {boundedDeclaredPublicRead} from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import {requireNativeHttpResponse} from '../../scraper-support/shared/nativeHttpResponse.js'
import {disposeResponseBody} from '../../scraper-support/shared/responseBodyDisposal.js'
import {isHttpAccessChallenge} from '../../scraper-support/utils/fetch.js'
import {firstPartyFailure} from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
const SOURCE='intellectdesignarena'
export const need=(ok,message)=>{if(!ok)throw Object.assign(firstPartyFailure(SOURCE,message),{failureKind:'parser_or_contract_error'})}
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
export function createCurrentReader(options,profile,started=performance.now()){
 const caller=options.signal,sourceMs=options.sourceTimeoutMs??120000,requestMs=options.requestTimeoutMs??15000,interval=options.requestIntervalMs??1000,maxReads=options.maxRequests??24,injected=options.fetchImpl
 caller?.throwIfAborted();need(!options.fetchPage&&!options.probeUrl&&!options.fetchBrowserText&&!options.fetchProtocolTolerantText,'unsupported metadata-free native callback')
 need(Number.isSafeInteger(sourceMs)&&sourceMs>0&&sourceMs<=180000&&Number.isSafeInteger(requestMs)&&requestMs>0&&requestMs<=20000&&Number.isSafeInteger(interval)&&interval>=0&&interval<=5000&&(injected||interval>=1000)&&(injected==null||typeof injected==='function')&&Number.isSafeInteger(maxReads)&&maxReads>0&&maxReads<=24,'invalid native request bounds')
 const allowed=new Map([...profile.documents.map(p=>[p.url,{...p,request:{method:'GET'}}]),[profile.listing.url,{kind:'json',request:{method:'POST',body:profile.listing.body}}]]),owner=new AbortController(),expired=new DOMException(SOURCE+' source deadline exceeded','TimeoutError'),timer=setTimeout(()=>owner.abort(expired),sourceMs),signal=caller?AbortSignal.any([caller,owner.signal]):owner.signal,receipts=[]
 let next=0,total=0,inFlight=false
 const check=()=>{caller?.throwIfAborted();if(performance.now()-started>=sourceMs&&!owner.signal.aborted)owner.abort(expired);signal.throwIfAborted()}
 return {check,close(){clearTimeout(timer);owner.abort()},stats:()=>({requests:receipts.length,decodedBytes:total,sourceTimeoutMs:sourceMs,requestTimeoutMs:requestMs,requestIntervalMs:interval,receipts:structuredClone(receipts)}),async read(url){
  check();need(allowed.has(url)&&!inFlight&&receipts.length<maxReads,'unbound/concurrent/excessive native read');inFlight=true
  const descriptor=allowed.get(url);let receipt,observedHTTPError
  try{
   if(next>performance.now())try{await delay(next-performance.now(),undefined,{signal})}catch(error){check();throw error}
   check();next=performance.now()+interval;receipt={requestedURL:url,method:descriptor.request.method,requestedAt:new Date().toISOString(),bodyComplete:false};receipts.push(receipt)
   const requestStarted=performance.now()
   const original=await boundedDeclaredPublicRead(url,{signal,request:descriptor.request,timeoutMs:requestMs,overflowError:firstPartyFailure(SOURCE,'native16MiB byte ceiling exceeded'),fetchImpl:async(requested,init)=>{
    const response=await(injected??globalThis.fetch)(requested,{...init,credentials:'omit',cache:'no-store',headers:{Accept:descriptor.kind==='json'?'application/json':descriptor.kind==='javascript'?'application/javascript,text/javascript':'text/html',...(descriptor.request.method==='POST'?{'Content-Type':'application/json'}:{})}})
    try{
     caller?.throwIfAborted();Object.assign(receipt,{status:response.status,finalURL:response.url,headers:Object.fromEntries(response.headers)})
     // Only headers admitted within both absolute budgets own HTTP priority.
     // A timely denial still owns its result if disposal later crosses a budget.
     check();if(performance.now()-requestStarted>=requestMs)throw new DOMException('The operation was aborted due to timeout','TimeoutError')
     if(descriptor.location&&response.status===descriptor.status&&!isHttpAccessChallenge(response))need(response.url===requested&&response.headers.get('location')===descriptor.location,'exact own native redirect changed')
     else try{await requireNativeHttpResponse({status:response.status,url:response.url,headers:response.headers,body:null},requested,{context:SOURCE+' current native read',signal:init.signal,callerSignal:caller??null})}catch(error){observedHTTPError=error;throw error}
     return response
    }catch(error){disposeResponseBody(response,{bestEffort:true}).catch(()=>{});throw error}
   }})
   check();const bytes=Buffer.from(original.bodyBase64,'base64');total+=bytes.length;Object.assign(receipt,{bodyComplete:true,bodyBytes:bytes.length,bodySHA256:sha(bytes)})
   need(total<=32*1024*1024,'aggregate native32MiB byte ceiling exceeded')
   const mime=original.headers['content-type']??'',pattern=descriptor.kind==='html'?/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i:descriptor.kind==='json'?/^application\/json(?:;|$)/i:/^(?:application|text)\/(?:x-)?(?:java|ecma)script(?:;|$)/i
   need(pattern.test(mime),'original native MIME changed');const text=new TextDecoder('utf8',{fatal:true}).decode(bytes);check();return{url,status:original.status,location:original.headers.location??null,text,sha256:receipt.bodySHA256,bytes:bytes.length}
  }catch(error){caller?.throwIfAborted();if(observedHTTPError)throw observedHTTPError;check();throw error}
  finally{if(receipt)receipt.completedAt=new Date().toISOString();inFlight=false}
 }}
}
