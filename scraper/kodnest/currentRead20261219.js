import {createHash} from 'node:crypto'
import {types} from 'node:util'
import {isHttpAccessChallenge} from '../../scraper-support/utils/fetch.js'

export const failure=message=>Object.assign(new Error('KodNest current native publication: '+message),{
 softFailure:true,failureKind:'coverage_gap',abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
})
export const need=(ok,message)=>{if(!ok)throw failure(message)}
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const timeout=message=>Object.assign(new DOMException(message,'TimeoutError'),{
 softFailure:true,failureKind:'network_or_timeout',abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
})
const ignore=operation=>{try{Promise.resolve(operation()).catch(()=>{})}catch{/* Cleanup cannot replace the owned result. */}}
const typedArray=Object.getPrototypeOf(Uint8Array.prototype)
const intrinsic=name=>Object.getOwnPropertyDescriptor(typedArray,name).get
const byteLength=intrinsic('byteLength'),byteOffset=intrinsic('byteOffset'),backingBuffer=intrinsic('buffer')
export const CURRENT_LIMITS=Object.freeze({sourceTimeoutMs:120000,openingTimeoutMs:60000,requestTimeoutMs:25000,
 requestIntervalMs:1000,maxRequests:8,maxEntityBytes:1500000,maxAggregateBytes:6*1024*1024})
const caps=Object.freeze({corporate:524288,html:524288,program:1048576,redirect:1024})

export function captureCurrentOptions(defaults={},passed={}){
 const started=performance.now(),options={}
 let caller,sourceMs=CURRENT_LIMITS.sourceTimeoutMs
 const check=()=>{caller?.throwIfAborted();if(performance.now()-started>=sourceMs)throw timeout('KodNest source entry deadline exceeded')}
 const descriptor=(owner,key)=>{try{const value=owner==null?undefined:Object.getOwnPropertyDescriptor(owner,key);check();return value?.enumerable?value:undefined}catch(error){check();throw error}}
 const read=key=>{
  check();const passedDescriptor=descriptor(passed,key),selected=passedDescriptor??descriptor(defaults,key),owner=passedDescriptor?passed:defaults
  let value
  try{value=selected?Object.hasOwn(selected,'value')?selected.value:selected.get?.call(owner):undefined}catch(error){check();throw error}
  if(key==='signal')caller=value
  if((key==='sourceTimeoutMs'||key==='sourceBudgetMs'&&options.sourceTimeoutMs==null||key==='timeoutMs'&&options.sourceTimeoutMs==null&&options.sourceBudgetMs==null)&&value!=null){caller?.throwIfAborted();need(Number.isSafeInteger(value)&&value>0&&value<=CURRENT_LIMITS.sourceTimeoutMs,'invalid reduced '+key);sourceMs=value}
  check();options[key]=value
 }
 read('signal');read('sourceTimeoutMs');read('sourceBudgetMs');read('timeoutMs')
 for(const key of ['fetchPage','fetchImpl','fetchText','fetchBrowserText','fetchProtocolTolerantText','probeUrl','fetchJson',
  'now','maxJobs','onAudit','onNativeAudit','onRecords','pageSize','maxPages',...Object.keys(CURRENT_LIMITS).filter(key=>key!=='sourceTimeoutMs')])read(key)
 return{started,caller,options,checkEntry:check}
}

export function createCurrentReader(context,allowed){
 const {started,caller,options}=context,limits={}
 context.checkEntry()
 for(const [key,maximum] of Object.entries(CURRENT_LIMITS)){
  const value=options[key]??(key==='sourceTimeoutMs'?options.sourceBudgetMs??options.timeoutMs:undefined)??maximum
  need(Number.isSafeInteger(value)&&value>=(key==='requestIntervalMs'?0:1)&&value<=maximum,'invalid reduced '+key)
  limits[key]=value
 }
 need(limits.maxRequests>=8,'opening and closing request reservation cannot fit')
 const owner=new AbortController(),sourceExpired=timeout('KodNest source deadline exceeded')
 const signal=caller?AbortSignal.any([caller,owner.signal]):owner.signal
 const sourceDeadline=started+limits.sourceTimeoutMs
 const timer=setTimeout(()=>owner.abort(sourceExpired),Math.max(1,Math.ceil(sourceDeadline-performance.now())))
 const receipts=[],disposed=new WeakSet(),released=new WeakSet()
 let phase='opening',phaseDeadline=Math.min(sourceDeadline,started+Math.min(limits.openingTimeoutMs,limits.sourceTimeoutMs/2)),aggregate=0,next=0
 const check=()=>{
  caller?.throwIfAborted()
  if(performance.now()>=sourceDeadline&&!owner.signal.aborted)owner.abort(sourceExpired)
  signal.throwIfAborted()
  if(performance.now()>=phaseDeadline)throw timeout('KodNest opening deadline / closing reservation exceeded')
 }
 const release=reader=>{if(!reader||released.has(reader))return;released.add(reader);ignore(()=>reader.releaseLock())}
 const cancelReader=(reader,reason)=>{if(!reader)return;if(!disposed.has(reader)){disposed.add(reader);ignore(()=>reader.cancel(reason))}release(reader)}
 const cancelResponse=(response,reason)=>ignore(()=>{const body=response?.body;if(!body||disposed.has(body))return;disposed.add(body);return body.cancel(reason)})
 const wait=(operation,scopedSignal=signal,scopedCheck=check,disposeLate)=>boundedWait(operation,scopedSignal,scopedCheck,caller,disposeLate)












 const finishRead=(requestTimer,reader,receipt,complete,requestCheck)=>{
  let bookkeepingError
  try{clearTimeout(requestTimer)}catch(error){bookkeepingError=error}
  if(complete)release(reader)
  try{receipt.completedAt=new Date().toISOString()}catch(error){bookkeepingError??=error}
  caller?.throwIfAborted();if(complete){requestCheck();if(bookkeepingError)throw bookkeepingError}
 }
 try{check()}catch(error){clearTimeout(timer);throw error}
 return{limits,caller,signal,receipts,check,wait,
  beginClosing(){check();phase='closing';phaseDeadline=sourceDeadline;check()},
  close(success=false){
   let cleanupFailed=false,cleanupError
   try{clearTimeout(timer)}catch(error){cleanupFailed=true;cleanupError=error}
   try{owner.abort()}catch(error){cleanupFailed=true;cleanupError=error}
   caller?.throwIfAborted();if(success&&performance.now()>=sourceDeadline)throw sourceExpired
   if(success&&cleanupFailed)throw cleanupError
  },
  async read(url,kind,{redirectTo=null}={}){
   check();need(allowed.has(url)&&Object.hasOwn(caps,kind)&&receipts.length<limits.maxRequests,'unbound or excessive current read')
   while(performance.now()<next){
    let pacingTimer
    try{await wait(()=>new Promise(resolve=>{pacingTimer=setTimeout(resolve,Math.ceil(next-performance.now()))}))}finally{clearTimeout(pacingTimer)}
    check()
   }
   check();const requestStart=performance.now(),requestDeadline=Math.min(requestStart+limits.requestTimeoutMs,phaseDeadline)
   const local=new AbortController(),requestExpired=timeout('KodNest request deadline exceeded')
   const requestSignal=AbortSignal.any([signal,local.signal])
   const requestCheck=()=>{caller?.throwIfAborted();check();if(performance.now()>=requestDeadline&&!local.signal.aborted)local.abort(requestExpired);requestSignal.throwIfAborted()}
   const requestTimer=setTimeout(()=>local.abort(requestExpired),Math.max(1,Math.ceil(requestDeadline-performance.now())))
   const receipt={index:receipts.length,phase,method:'GET',url,kind,requestedAt:new Date().toISOString(),bytes:0,bodyComplete:false}
   receipts.push(receipt);next=requestStart+limits.requestIntervalMs
   let response,reader,complete=false,denial
   try{
    const request={method:'GET',redirect:'manual',credentials:'omit',signal:requestSignal,headers:{
     Accept:kind==='program'?'application/javascript,text/javascript':'text/html,application/xhtml+xml',
     'User-Agent':'Mozilla/5.0 (compatible; Jobverify public careers reader)',
    }}
    response=(await wait(()=>{const fetch=options.fetchImpl??globalThis.fetch;requestCheck();return fetch(url,request)},requestSignal,requestCheck,cancelResponse)).value
    requestCheck();const status=response.status;requestCheck();receipt.status=status
    if([401,402,403,406,407,429,451].includes(status)){
     denial=Object.assign(failure('public HTTP '+status+'; origin stopped'),{status,statusCode:status,failureKind:'public_access_denied'})
     // Retain the earlier physical denial if later response metadata fails or
     // runs beyond its budget. A missing URL is still explicitly diagnosed.
     receipt.finalURL=response.url;caller?.throwIfAborted();receipt.responseIdentityQualified=receipt.finalURL===url
     if(!receipt.responseIdentityQualified)denial.message+='; native response identity changed or missing'
     throw denial
    }
    receipt.finalURL=response.url;requestCheck();receipt.redirected=response.redirected;requestCheck()
    need(receipt.finalURL===url&&receipt.redirected===false,'changed or prefollowed response authority')
    const headers=response.headers;requestCheck();receipt.headers={}
    for(const [name,value] of Reflect.apply(nativeHeaderEntries,headers,[])){requestCheck();if(name.toLowerCase()!=='set-cookie')receipt.headers[name]=value}
    requestCheck()
    const metadata={status,url:receipt.finalURL,headers:new Headers(receipt.headers)}
    if(isHttpAccessChallenge(metadata)){denial=Object.assign(failure('public access challenge; origin stopped'),{status,failureKind:'public_access_denied'});throw denial}
    need(status===(redirectTo?301:200),'unexpected native HTTP '+status)
    if(redirectTo)need(url==='https://www.kodnest.com/'&&redirectTo==='https://kodnest.com/'&&receipt.headers.location===redirectTo,'unreviewed public redirect')
    const mime=metadata.headers.get('content-type')??''
    const pattern=kind==='json'||kind==='detail'?/^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?$/i:kind==='program'?/^(?:text|application)\/javascript(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?$/i:/^text\/html(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?$/i
    need(kind==='redirect'&&mime===''||pattern.test(mime),'unreviewed native MIME or charset')
    const cap=Math.min(limits.maxEntityBytes,caps[kind]),length=metadata.headers.get('content-length')
    need(length===null||/^\d+$/.test(length)&&Number(length)<=cap,'declared body limit exceeded')
    const body=response.body;requestCheck();const getReader=body?.getReader;requestCheck();need(typeof getReader==='function','original response byte stream required')
    reader=(await wait(()=>{
     const value=Reflect.apply(getReader,body,[]);return value
     // The bounded wait checks before inspecting or invoking any thenable.
     // Native promises retain late reader disposal through their intrinsic observer.
    },requestSignal,requestCheck,(value,reason)=>{if(value&&typeof value.cancel==='function'){reader=value;cancelReader(value,reason)}else cancelResponse(response,reason)})).value
    const chunks=[]
    for(;;){
     const item=(await wait(()=>{const read=reader.read;requestCheck();return Reflect.apply(read,reader,[])},requestSignal,requestCheck)).value;requestCheck()
     const done=item.done;requestCheck();if(done)break
     const value=item.value;requestCheck();need(types.isUint8Array(value),'original Uint8Array chunks required')
     const size=byteLength.call(value);receipt.bytes+=size;aggregate+=size
     need(receipt.bytes<=cap&&aggregate<=limits.maxAggregateBytes&&(phase!=='opening'||aggregate<=limits.maxAggregateBytes/2),'original entity/aggregate/closing byte reservation exceeded')
     chunks.push(Buffer.from(new Uint8Array(backingBuffer.call(value),byteOffset.call(value),size)));requestCheck()
    }
    const raw=Buffer.concat(chunks);requestCheck();receipt.bodyBase64=raw.toString('base64');requestCheck();receipt.sha256=sha(raw);requestCheck();receipt.bodyComplete=true
    if(redirectTo)need(raw.length===0,'canonical redirect body changed')
    need(!(raw[0]===0xef&&raw[1]===0xbb&&raw[2]===0xbf),'unreviewed native byte order mark')
    const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(raw);requestCheck();need(Buffer.from(text).equals(raw),'original UTF8 roundtrip changed');requestCheck()
    if(/cf-chl-|\/cdn-cgi\/challenge-platform|<title[^>]*>\s*(?:Just a moment|Access Denied|Vercel Security Checkpoint)/i.test(text)){
     denial=Object.assign(failure('published access challenge; origin stopped'),{status,failureKind:'public_access_denied'});throw denial
    }
    complete=true;return{raw,text,receipt}
   }catch(error){
    if(reader)cancelReader(reader,error);else cancelResponse(response,error)
    caller?.throwIfAborted();if(denial)throw denial;requestCheck();throw error
   }finally{finishRead(requestTimer,reader,receipt,complete,requestCheck)}
  },
 }
}

// A non-thenable box prevents Promise resolution from inspecting a publisher
// value again after its deadline and cancellation checks have already run.
const NativePromise=Promise,nativePromisePrototype=Promise.prototype,nativeHeaderEntries=Headers.prototype.entries
function hasIntrinsicPromiseConstructor(value){
 if(Object.getPrototypeOf(value)!==nativePromisePrototype)return false
 const descriptor=Object.getOwnPropertyDescriptor(value,'constructor')??Object.getOwnPropertyDescriptor(nativePromisePrototype,'constructor')
 return descriptor&&Object.hasOwn(descriptor,'value')&&descriptor.value===NativePromise
}
function boundedWait(operation,signal,check,caller,disposeLate){
 return new NativePromise((resolve,reject)=>{
  let settled=false,reason
  const seen=new WeakSet(),detach=()=>signal.removeEventListener('abort',aborted)
  const fail=error=>{if(settled)return;try{check()}catch(owned){error=owned}settled=true;reason=error;detach();queueMicrotask(()=>reject(error))}
  const aborted=()=>fail(caller?.aborted?caller.reason:signal.reason)
  const discard=value=>{if(disposeLate)ignore(()=>disposeLate(value,reason))}
  // Defer rejection one microtask so an already-fulfilled native acquisition can
  // dispose its reader before the enclosing read falls back to body cancellation.
  // Await observes an ordinary intrinsic Promise without invoking its replaceable
  // .then or constructing a species Promise. Reject nonstandard constructor
  // descriptors without invoking publisher accessors, even during late disposal.
  const observeNative=async value=>{try{const result=await value;adopt(result)}catch(error){fail(error)}}
  const adopt=value=>{
   try{
    if(types.isPromise(value)){
     try{check()}catch(error){fail(error)}
     if(!hasIntrinsicPromiseConstructor(value)){
      fail(TypeError('Unreviewed native Promise constructor metadata'));discard(value);return
     }
     // Already-started ordinary promises can still release late resources.
     void observeNative(value);return
    }
    if(settled){discard(value);return}
    check()
    if(value!==null&&(typeof value==='object'||typeof value==='function')){
     const then=value.then;check()
     if(typeof then==='function'){
      if(seen.has(value))throw TypeError('Native read thenable cycle')
      seen.add(value);let called=false
      const resolveOnce=next=>{if(called)return;called=true;queueMicrotask(()=>adopt(next))}
      const rejectOnce=error=>{if(called)return;called=true;fail(error)}
      try{Reflect.apply(then,value,[resolveOnce,rejectOnce])}catch(error){if(!called)throw error}
      check();return
     }
    }
    check();settled=true;detach();resolve(Object.assign(Object.create(null),{value}))
   }catch(error){fail(error);discard(value)}
  }
  signal.addEventListener('abort',aborted,{once:true})
  try{check()}catch(error){fail(error);return}
  queueMicrotask(()=>{try{check();adopt(operation())}catch(error){fail(error)}})
 })
}
