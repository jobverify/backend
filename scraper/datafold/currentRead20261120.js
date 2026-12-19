import {createHash} from 'node:crypto'
import {types} from 'node:util'
import {setTimeout as delay} from 'node:timers/promises'
import {disposeResponseBody,disposeResponseReader} from '../../scraper-support/shared/responseBodyDisposal.js'
import {requireNativeHttpResponse} from '../../scraper-support/shared/nativeHttpResponse.js'

export function currentReader(initial,origins,options={},started=performance.now(),limits={maxReads:18,maxBytes:32000000}){
 const need=(ok,message)=>{if(!ok)throw Object.assign(Error('Current native transport: '+message),{abortRetries:true,nativeContradiction:true,failureKind:'parser_or_contract_error'})}
 const caller=options.signal,timeout=options.sourceTimeoutMs??180000,interval=options.requestIntervalMs??1200,requestMs=options.requestTimeoutMs??15000
 caller?.throwIfAborted()
 need(Number.isSafeInteger(timeout)&&timeout>0&&timeout<=180000&&Number.isSafeInteger(requestMs)&&requestMs>0&&requestMs<=20000&&Number.isSafeInteger(interval)&&interval>=0&&(interval>=1000||options.fetchImpl),'invalid finite deadlines/pacing')
 const expired=new DOMException('Current source deadline','TimeoutError')
 if(performance.now()-started>=timeout)throw expired
 const controller=new AbortController(),signal=caller?AbortSignal.any([caller,controller.signal]):controller.signal
 const timer=setTimeout(()=>controller.abort(expired),Math.max(1,timeout-(performance.now()-started))),allowed=new Set(initial),allowedPosts=new Map(),perOrigin=new Map(),denied=new Map(),observedHTTPResults=new WeakSet(),receipts=[]
 let count=0,total=0,exhausted=false
 const check=()=>{caller?.throwIfAborted();if(performance.now()-started>=timeout&&!controller.signal.aborted)controller.abort(expired);signal.throwIfAborted()}
 const race=async(pending,s)=>{let listener;try{s.throwIfAborted();return await Promise.race([pending,new Promise((_,reject)=>{listener=()=>reject(caller?.aborted?caller.reason:s.reason);s.addEventListener('abort',listener,{once:true});if(s.aborted)listener()})])}finally{if(listener)s.removeEventListener('abort',listener)}}
 return {check,signal,denied,receipts,isObservedHTTPError:error=>Boolean(error&&typeof error==='object'&&observedHTTPResults.has(error)),
  allow(url){const u=new URL(url);need(u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&origins.includes(u.origin),'unbound declared public origin');allowed.add(url)},
  allowPost(url,body){const u=new URL(url);need(u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&origins.includes(u.origin)&&typeof body==='string'&&body.length<=100000,'unbound declared read-only POST');allowedPosts.set(body,url)},
  close(){clearTimeout(timer);controller.abort()},
  async callback(fn,value){check();try{const result=await race(Promise.resolve().then(()=>{check();return fn(value)}),signal);check();return result}catch(error){check();throw error}},
  async read(url,{navigation=false,kind='html',method='GET',body=null}={}){
   check();need(method==='GET'&&body===null&&allowed.has(url)||method==='POST'&&kind==='json'&&allowedPosts.get(body)===url,'undeclared public request');const u=new URL(url);need(origins.includes(u.origin),'unbound native origin')
   if(denied.has(u.origin))throw denied.get(u.origin)
   if(exhausted||++count>limits.maxReads){exhausted=true;throw Object.assign(Error('Finite native read budget exhausted'),{nativeUnavailable:true})}
   const pause=interval-(performance.now()-(perOrigin.get(u.origin)??-Infinity));if(pause>0)await race(delay(pause,undefined,{signal}),signal);check();perOrigin.set(u.origin,performance.now())
   const requestStarted=performance.now(),requestExpired=new DOMException('Current request deadline','TimeoutError')
   const requestSignal=AbortSignal.any([signal,AbortSignal.timeout(requestMs)]),receipt={requestedUrl:url,method,...(body===null?{}:{requestBody:body}),startedAt:new Date().toISOString()};receipts.push(receipt)
   const checkRequest=()=>{check();if(performance.now()-requestStarted>=requestMs)throw requestExpired;requestSignal.throwIfAborted()}
   let response,reader,complete=false,disposed=false,observedHTTPError
   need(['html','program','json'].includes(kind),'unknown declared resource kind')
   const pending=Promise.resolve().then(()=>{checkRequest();return(options.fetchImpl??globalThis.fetch)(url,{method,...(body===null?{}:{body}),redirect:'manual',credentials:'omit',signal:requestSignal,headers:{...(body===null?{}:{'Content-Type':'application/json'}),Accept:kind==='json'?'application/json':kind==='program'?'application/javascript,text/javascript':'text/html,application/xhtml+xml'}})})
   pending.then(r=>{if(!response&&requestSignal.aborted)disposeResponseBody(r,{bestEffort:true}).catch(()=>{})},()=>{})
   try{
    response=await race(pending,requestSignal);checkRequest()
    need(response?.url===url&&response.redirected===false&&Number.isInteger(response.status)&&response.headers?.get,'original Response identity/redirect metadata unavailable')
    const redirect=navigation&&[301,302,307,308].includes(response.status)
    const metadata={status:response.status,statusText:response.statusText,url:response.url,headers:response.headers,body:null}
    checkRequest()
    if(!redirect)try{
     await requireNativeHttpResponse(metadata,url,{context:'Datafold public response',signal:requestSignal,callerSignal:caller??null})
    }catch(error){
     // Preserve an admitted physical result through cleanup-only deadline expiry.
     caller?.throwIfAborted();observedHTTPError=error;observedHTTPResults.add(error)
     if(error.softFailure)error.nativeUnavailable=true
     if(error.failureKind==='blocked_or_access_denied'||response.status===202)denied.set(u.origin,error)
     Object.assign(receipt,{url:response.url,status:response.status,redirected:response.redirected,headers:Object.fromEntries(response.headers),bodyComplete:false,bodyNotRead:true})
     disposed=true
     try{await disposeResponseBody(response,{signal:requestSignal,bestEffort:true})}catch{/* Preserve the in-budget physical status. */}
     caller?.throwIfAborted();throw error
    }
    checkRequest()
    const chunks=[];let byteCount=0
    if(response.body){reader=response.body.getReader();for(;;){checkRequest();const part=await race(reader.read(),requestSignal);checkRequest();if(part.done){complete=true;break}need(types.isUint8Array(part.value),'original byte chunk unavailable');const chunk=Buffer.from(part.value);if(chunk.length>4000000-byteCount||chunk.length>limits.maxBytes-total){exhausted=true;throw Object.assign(Error('Finite original body budget exhausted'),{nativeUnavailable:true})}byteCount+=chunk.length;total+=chunk.length;chunks.push(chunk)}}else complete=true
    const bytes=Buffer.concat(chunks);checkRequest()
    Object.assign(receipt,{url:response.url,status:response.status,redirected:response.redirected,headers:Object.fromEntries(response.headers),bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),bodyBase64:bytes.toString('base64'),bodyComplete:true})
    if(redirect){const text=new TextDecoder('utf8',{fatal:true}).decode(bytes);checkRequest();return{...receipt,text}}
    need(kind==='html'?/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(response.headers.get('content-type')??''):kind==='json'?/^application\/json(?:;|$)/i.test(response.headers.get('content-type')??''):/^(?:text|application)\/(?:javascript|ecmascript)(?:;|$)/i.test(response.headers.get('content-type')??''),'native declared document MIME differs')
    const text=new TextDecoder('utf8',{fatal:true}).decode(bytes);checkRequest();return{...receipt,text}
   }catch(error){receipt.error=error?.message;caller?.throwIfAborted();if(observedHTTPError)throw observedHTTPError;checkRequest();throw error}
   finally{if(!disposed){if(reader&&!complete)await disposeResponseReader(reader,{bestEffort:true});else if(!reader&&response&&!complete)await disposeResponseBody(response,{bestEffort:true})}try{reader?.releaseLock()}catch{/* A disposed reader can already be unlocked. */}caller?.throwIfAborted()}
  },
 }
}
export const nativeUnavailable=error=>!error?.nativeContradiction&&(error?.nativeUnavailable||error?.name==='TimeoutError'||error instanceof TypeError&&error.message==='fetch failed'||/^(?:ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|UND_ERR_\w+)$/.test(error?.cause?.code??error?.code??''))
