import {setTimeout as delay} from 'node:timers/promises'
import {boundedDeclaredPublicGet} from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import {disposeResponseBody} from '../../scraper-support/shared/responseBodyDisposal.js'

export const CONFIGURED='https://beo-software.in/careers',LISTING='https://beo-software.in/discover-jobs'
export const roleURL=url=>typeof url==='string'&&/^https:\/\/beo-software\.in\/careers-jobs-detail\/[a-z0-9-]+$/.test(url)
export const fail=(message,fields={})=>Object.assign(Error('BEO Software current public observations: '+message),{abortRetries:true,softFailure:true,failureKind:'parser_or_contract_error',lifecycleCleanupAllowed:false,...fields})

// Source-local admission around the existing bounded GET primitive. No implicit
// redirects, sessions, publisher programs, application URLs or retries.
export function currentReader(options,started=performance.now()){
 const caller=options.signal;caller?.throwIfAborted()
 const option=fn=>{caller?.throwIfAborted();try{return fn()}finally{caller?.throwIfAborted()}}
 if(option(()=>options.fetchText)||option(()=>options.fetchPage)||option(()=>options.fetchJson))throw fail('original HTTP Responses are required; body-only callbacks cannot qualify current authority')
 const fetchImpl=option(()=>options.fetchImpl)??option(()=>globalThis.fetch),sourceMs=option(()=>options.sourceTimeoutMs)??90000,requestMs=option(()=>options.requestTimeoutMs)??10000,interval=option(()=>options.requestIntervalMs)??1100
 if(typeof fetchImpl!=='function'||!Number.isSafeInteger(sourceMs)||sourceMs<1||sourceMs>120000||!Number.isSafeInteger(requestMs)||requestMs<1||requestMs>10000||!Number.isSafeInteger(interval)||interval<0||interval>10000||interval<1100&&fetchImpl===globalThis.fetch)throw fail('invalid bounded public read options')
 const controller=new AbortController(),sourceExpired=new DOMException('BEO Software source deadline exceeded','TimeoutError'),signal=caller?AbortSignal.any([caller,controller.signal]):controller.signal,allowed=new Set([CONFIGURED,LISTING]),receipts=[]
 const timer=setTimeout(()=>controller.abort(sourceExpired),Math.max(1,sourceMs-(performance.now()-started)))
 let last=-Infinity,total=0,terminal
 const check=()=>{caller?.throwIfAborted();if(performance.now()-started>=sourceMs&&!controller.signal.aborted)controller.abort(sourceExpired);signal.throwIfAborted()}
 return{check,receipts,caller,
  allow(url){check();if(!roleURL(url))throw fail('unbound role URL');allowed.add(url)},
  async read(url){
   check();if(!allowed.has(url)||receipts.length>=24)throw fail('undeclared public URL or read budget exceeded')
   for(;;){const wait=interval-(performance.now()-last);if(wait<=0)break;try{await delay(Math.ceil(wait),undefined,{signal})}catch(error){caller?.throwIfAborted();throw error}check()}
   check();last=performance.now();const requestStarted=last,expired=new DOMException('BEO Software request deadline exceeded','TimeoutError'),receipt={requestedUrl:url,method:'GET',requestedAt:new Date().toISOString(),status:null,bodyComplete:false};receipts.push(receipt)
   const requestCheck=()=>{check();if(performance.now()-requestStarted>=requestMs)throw expired},take=fn=>{requestCheck();try{return fn()}finally{requestCheck()}}
   let redirect,ownedDisposal,accepted=false
   const dispose=response=>ownedDisposal??=disposeResponseBody(response,{signal:caller,bestEffort:true})
   try{
    const response=await boundedDeclaredPublicGet(url,{signal,timeoutMs:requestMs,overflowError:fail('public entity exceeds16MiB'),fetchImpl:async(requested,init)=>{
     let raw
     try{
      requestCheck();raw=await fetchImpl(requested,{...init,credentials:'omit'});requestCheck()
      const status=take(()=>raw.status);receipt.status=status
      if(status!==200)terminal=fail('HTTP '+status,{status,failureKind:[401,403,429,451].includes(status)?'blocked_or_access_denied':'surface_drift_or_fail_closed',nativeResponseReceipt:receipt})
      const headers=take(()=>raw.headers),get=take(()=>headers.get),header=name=>take(()=>Reflect.apply(get,headers,[name])),location=header('location'),challenge=header('cf-mitigated')==='challenge'||header('x-amzn-waf-action')==='challenge'
      Object.assign(receipt,{finalURL:take(()=>raw.url),redirected:take(()=>raw.redirected),headers:take(()=>Object.fromEntries(headers))})
      if(receipt.finalURL!==requested||receipt.redirected!==false)throw terminal??fail('automatic redirect/final identity changed')
      if(status===301&&requested===CONFIGURED&&!challenge&&new URL(location,requested).href===LISTING){redirect={url:requested,status:301,headers:receipt.headers,declaredTarget:LISTING,bodyNotRead:true};receipt.bodyNotRead=true;terminal=undefined;await dispose(raw);throw redirect}
      if(status!==200||challenge){terminal??=fail('public access challenge',{status,accessChallenge:true,failureKind:'blocked_or_access_denied',nativeResponseReceipt:receipt});receipt.bodyNotRead=true;throw terminal}
      if(!/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(header('content-type')??''))throw fail('public HTML MIME differs')
      requestCheck();accepted=true;return raw
     }catch(error){if(raw&&!accepted)await dispose(raw);caller?.throwIfAborted();if(terminal)throw terminal;requestCheck();throw error}
    }})
    requestCheck();const bytes=Buffer.from(response.bodyBase64,'base64');total+=bytes.length
    if(bytes.length>4000000||total>16000000)throw fail('finite4MB entity/16MB aggregate budget exceeded')
    const body=new TextDecoder('utf8',{fatal:true}).decode(bytes);requestCheck();Object.assign(receipt,{bodyComplete:true,bytes:bytes.length,bodyBase64:response.bodyBase64})
    if(/<title[^>]*>\s*(?:Just a moment|Attention Required|Access Denied|Forbidden|Robot Check|Security Verification|Verify you are human)|cf-chl-|\/cdn-cgi\/challenge-platform|id=["']challenge-form/i.test(body))throw fail('public access challenge',{status:response.status,accessChallenge:true,failureKind:'blocked_or_access_denied',nativeResponseReceipt:receipt})
    return{url,status:response.status,headers:response.headers,body}
   }catch(error){caller?.throwIfAborted();if(terminal)throw terminal;requestCheck();if(error===redirect)return redirect;throw error}
   finally{receipt.completedAt=new Date().toISOString()}
  },
  close(){clearTimeout(timer);controller.abort()},
 }
}
