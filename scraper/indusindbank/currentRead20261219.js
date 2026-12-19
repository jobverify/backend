import {createHash} from 'node:crypto'
import {types} from 'node:util'
import {setTimeout as delay} from 'node:timers/promises'
import {requireNativeHttpResponse} from '../../scraper-support/shared/nativeHttpResponse.js'
const ignore=fn=>{try{Promise.resolve(fn()).catch(()=>{})}catch{/* Preserve physical HTTP/caller result. */}}
export const contract=message=>Object.assign(Error('IndusInd current public observation: '+message),{failureKind:'parser_or_contract_error',abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false})
export const need=(ok,message)=>{if(!ok)throw contract(message)}
const key=(url,request)=>JSON.stringify([url,request.method,request.body??null])
export function createCurrentReader(options,started){
 const caller=options.signal,sourceMs=options.sourceTimeoutMs??180000,requestMs=options.requestTimeoutMs??20000,interval=options.requestIntervalMs??1000,maxRequests=options.maxRequests??64
 caller?.throwIfAborted();need(Number.isSafeInteger(sourceMs)&&sourceMs>0&&sourceMs<=180000&&Number.isSafeInteger(requestMs)&&requestMs>0&&requestMs<=25000,'invalid deadline bound');need(Number.isSafeInteger(interval)&&interval>=0&&interval<=5000&&(options.fetchImpl||interval>=1000),'invalid physical request spacing');need(Number.isSafeInteger(maxRequests)&&maxRequests>0&&maxRequests<=128,'invalid request bound')
 const expired=new DOMException('IndusInd source deadline','TimeoutError'),controller=new AbortController(),signal=caller?AbortSignal.any([caller,controller.signal]):controller.signal,deadline=started+sourceMs
 if(performance.now()>=deadline)throw expired
 const timer=setTimeout(()=>controller.abort(expired),Math.max(1,deadline-performance.now())),allowed=new Set(),denied=new Map(),observedHTTP=new WeakSet(),receipts=[]
 let next=0,total=0,inFlight=false
 const check=()=>{caller?.throwIfAborted();if(performance.now()>=deadline&&!controller.signal.aborted)controller.abort(expired);signal.throwIfAborted()}
 const race=async(pending,s)=>{let listener;try{s.throwIfAborted();return await Promise.race([pending,new Promise((_,reject)=>{listener=()=>reject(caller?.aborted?caller.reason:s.reason);s.addEventListener('abort',listener,{once:true});if(s.aborted)listener()})])}finally{if(listener)s.removeEventListener('abort',listener)}}
 return{check,receipts,isObservedHTTPError:e=>Boolean(e&&typeof e==='object'&&observedHTTP.has(e)),close(){clearTimeout(timer);controller.abort()},allow(url,request={method:'GET'}){const u=new URL(url);need(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&['https://www.indusind.bank.in','https://app1100.workline.hr'].includes(u.origin),'unbound declared public URL');need(['GET','POST'].includes(request.method)&&(request.method==='GET'?request.body===undefined:typeof request.body==='string'&&Buffer.byteLength(request.body)<=1024),'invalid declared read descriptor');allowed.add(key(url,request))},async callback(fn,value){check();const result=await race(Promise.resolve().then(()=>{check();return fn(value)}),signal);check();return result},async read(url,{kind='html',phase='opening',request={method:'GET'}}={}){
  check();need(allowed.has(key(url,request))&&!inFlight&&receipts.length<maxRequests,'undeclared, concurrent or excessive public read');if(denied.has(new URL(url).origin))throw denied.get(new URL(url).origin);inFlight=true
  let response,reader,complete=false,disposed=false,admittedHTTP,receipt
  try{if(next>performance.now())await race(delay(next-performance.now(),undefined,{signal}),signal);check();next=performance.now()+interval
   const start=performance.now(),requestExpired=new DOMException('IndusInd request deadline','TimeoutError'),requestSignal=AbortSignal.any([signal,AbortSignal.timeout(requestMs)]),checkRequest=()=>{check();if(performance.now()-start>=requestMs)throw requestExpired;requestSignal.throwIfAborted()}
   need(['html','javascript','json'].includes(kind),'unknown declared entity kind')
   const headers={Accept:kind==='json'?'application/json':kind==='javascript'?'application/javascript,text/javascript':'text/html,application/xhtml+xml',...(request.method==='POST'?{'Content-Type':'application/json; charset=utf-8'}:{})}
   receipt={requestedUrl:url,method:request.method,...(request.body!==undefined?{requestBody:request.body}:{}),requestHeaders:headers,redirect:'manual',credentials:'omit',phase,requestedAt:new Date().toISOString(),bodyComplete:false};receipts.push(receipt)
   const pending=Promise.resolve().then(()=>{checkRequest();return(options.fetchImpl??globalThis.fetch)(url,{method:request.method,...(request.body!==undefined?{body:request.body}:{}),headers,redirect:'manual',credentials:'omit',signal:requestSignal})})
   pending.then(r=>{if(!response&&requestSignal.aborted)ignore(()=>r?.body?.cancel(requestSignal.reason))},()=>{})
   response=await race(pending,requestSignal);checkRequest();need(response?.url===url&&response.redirected===false&&Number.isInteger(response.status)&&response.headers?.get,'original HTTP identity/redirect metadata differs')
   Object.assign(receipt,{url:response.url,status:response.status,redirected:response.redirected,headers:Object.fromEntries(response.headers)})
   try{await requireNativeHttpResponse({status:response.status,statusText:response.statusText,url:response.url,headers:response.headers,body:null},url,{context:'IndusInd public read',signal:requestSignal,callerSignal:caller??null})}catch(error){caller?.throwIfAborted();admittedHTTP=error;observedHTTP.add(error);if(error.failureKind==='blocked_or_access_denied'||response.status===202)denied.set(new URL(url).origin,error);receipt.bodyNotRead=true;disposed=true;ignore(()=>response.body?.cancel(error));caller?.throwIfAborted();throw error}
   checkRequest();const expected=kind==='json'?/^application\/json(?:;|$)/i:kind==='javascript'?/^(?:text|application)\/(?:javascript|ecmascript)(?:;|$)/i:/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i;need(expected.test(response.headers.get('content-type')??''),'complete200 declared MIME differs')
   const chunks=[];let size=0
   if(response.body){reader=response.body.getReader();for(;;){checkRequest();const part=await race(reader.read(),requestSignal);checkRequest();if(part.done){complete=true;break}need(types.isUint8Array(part.value),'original native body is not bytes');const b=Buffer.from(part.value);need(b.length<=5*1024*1024-size&&b.length<=24*1024*1024-total,'original entity/aggregate byte bound');size+=b.length;total+=b.length;chunks.push(b)}}else complete=true
   const bytes=Buffer.concat(chunks);Object.assign(receipt,{bodyBase64:bytes.toString('base64'),bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),bodyComplete:true,completedAt:new Date().toISOString()});const text=new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(bytes);checkRequest();return{...receipt,text}
  }catch(error){if(receipt)receipt.error=error?.message;caller?.throwIfAborted();if(admittedHTTP)throw admittedHTTP;check();throw error}
  finally{if(!disposed){if(reader&&!complete)ignore(()=>reader.cancel(caller?.reason??signal.reason));else if(!reader&&response&&!complete)ignore(()=>response.body?.cancel(caller?.reason??signal.reason))}try{reader?.releaseLock()}catch{/* Preserve outcome. */}inFlight=false;caller?.throwIfAborted()}
 }}
}
