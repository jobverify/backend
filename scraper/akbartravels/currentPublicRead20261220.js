import {setTimeout as delay} from 'node:timers/promises'
import {boundedDeclaredPublicGet} from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import {buildHttpError,isHttpAccessChallenge} from '../../scraper-support/utils/fetch.js'
import {disposeResponseBody} from '../../scraper-support/shared/responseBodyDisposal.js'

const rootURL='https://www.akbartravels.com/'
const profile={source:'Akbar Travels',redirects:[[rootURL,'https://www.akbartravels.com/in'],['https://www.akbartravels.com/careers','https://www.akbartravels.com/in/careers']],allowed:[rootURL,'https://www.akbartravels.com/in','https://www.akbartravels.com/careers','https://www.akbartravels.com/in/careers']},redirects=new Map(profile.redirects),allowed=new Set(profile.allowed)
const timeout=()=>new DOMException(profile.source+' configured read deadline exceeded','TimeoutError')
export function createConfiguredPublicRead(options={}){
 const caller=options.signal;caller?.throwIfAborted()
 const option=fn=>{caller?.throwIfAborted();try{return fn()}finally{caller?.throwIfAborted()}}
 const fetchImpl=option(()=>options.fetchImpl)??option(()=>globalThis.fetch),interval=option(()=>options.requestIntervalMs)??1000
 if(typeof fetchImpl!=='function'||!Number.isSafeInteger(interval)||interval<0||interval>10000||interval<1000&&fetchImpl===option(()=>globalThis.fetch))throw Error(profile.source+' invalid configured read options')
 const packets=[];let lastStart=-Infinity
 const allowedURL=url=>allowed.has(url)
 const readPage=async(initial,kind='html')=>{
  const entered=performance.now(),check=()=>{caller?.throwIfAborted();if(performance.now()-entered>=10000)throw timeout()}
  let url=initial
  for(let hop=0;hop<2;hop++){
   check();if(!allowedURL(url))throw Error(profile.source+' URL outside configured public authority')
   const wait=interval-(performance.now()-lastStart)
   if(wait>0)try{await delay(Math.ceil(wait),undefined,{signal:caller})}catch(error){caller?.throwIfAborted();throw error}
   check();lastStart=performance.now()
   let terminal,admissionError,disposal
   const dispose=response=>disposal??=disposeResponseBody(response,{signal:caller,bestEffort:true})
   try{
    const remaining=Math.ceil(10000-(performance.now()-entered));check()
    const packet=await boundedDeclaredPublicGet(url,{timeoutMs:remaining,signal:caller,overflowError:Error(profile.source+' configured body exceeds16MiB'),fetchImpl:async(requested,init)=>{
     let response
     try{
      check();response=await fetchImpl(requested,{...init,credentials:'omit'});check()
      const take=fn=>{check();try{return fn()}finally{check()}},status=take(()=>response.status)
      // A timely physical status is retained even if later identity/header proof is unavailable.
      if(status!==200)terminal=Object.assign(Error('HTTP '+status+' for '+requested),{status,httpStatus:status,requestedUrl:requested,responseUrl:null,abortRetries:true,nativeResponseReceipt:{url:requested,status,finalURL:null,redirected:null,headers:null,bodyNotRead:true,metadataComplete:false}})
      const headers=take(()=>response.headers),get=take(()=>headers?.get)
      if(typeof get!=='function')throw Error(profile.source+' unavailable configured header reader')
      const values=new Map()
      for(const key of ['location','cf-mitigated','x-amzn-waf-action','content-type','retry-after']){
       const value=take(()=>Reflect.apply(get,headers,[key]))
       if(value!=null&&typeof value!=='string')throw Error(profile.source+' invalid configured header value')
       values.set(key,value??null)
      }
      const iterable=take(()=>headers[Symbol.iterator]),iterator=take(()=>Reflect.apply(iterable,headers,[])),next=take(()=>iterator.next),entries=[]
      for(;;){
       const step=take(()=>Reflect.apply(next,iterator,[])),done=take(()=>step.done)
       if(done)break
       if(entries.length>=1024)throw Error(profile.source+' configured header count exceeded')
       const pair=take(()=>step.value),key=take(()=>pair[0]),value=take(()=>pair[1])
       if(typeof key!=='string'||typeof value!=='string')throw Error(profile.source+' invalid configured header entry')
       if(key.toLowerCase()!=='set-cookie')entries.push([key,value])
      }
      const finalURL=take(()=>response.url),redirected=take(()=>response.redirected),stable={status,url:finalURL,headers:{get:key=>values.get(key)}}
      const location=values.get('location'),challenge=isHttpAccessChallenge(stable),receipt={url:requested,status,finalURL,redirected,headers:Object.fromEntries(entries),bodyNotRead:true}
      const temporaryIndiaRedirect=status===302&&requested===rootURL&&location!==null&&URL.canParse(location,requested)
       &&new URL(location,requested).href===redirects.get(requested)
      const redirect=(status===301&&redirects.get(requested)===location)||temporaryIndiaRedirect
      if(status!==200&&!redirect||challenge){terminal=Object.assign(buildHttpError(stable,requested),{abortRetries:true,nativeResponseReceipt:receipt});throw terminal}
      terminal=undefined
      if(redirected!==false||finalURL!==requested)throw Error(profile.source+' unexpected automatic redirect or final URL')
      const mime=values.get('content-type')??''
      if(!temporaryIndiaRedirect&&!(kind==='json'?/(?:application|text)\/(?:[\w.+-]*\+)?json\b/i:/text\/html|application\/xhtml\+xml/i).test(mime))throw Error(profile.source+' unexpected configured response MIME')
      check();return response
     }catch(error){admissionError=error;if(response)await dispose(response);caller?.throwIfAborted();if(terminal)throw terminal;check();throw error}
    }})
    check();const bytes=Buffer.from(packet.bodyBase64,'base64'),text=bytes.toString('utf8');check()
    if(bytes.length>2097152||!Buffer.from(text).equals(bytes))throw Error(profile.source+' configured body size/UTF8 changed')
    const receipt={url,status:packet.status,finalURL:packet.url,redirected:false,headers:Object.fromEntries(Object.entries(packet.headers).filter(([key])=>key.toLowerCase()!=='set-cookie')),bodyBase64:packet.bodyBase64,bytes:bytes.length};packets.push(receipt)
    if(/<title[^>]*>\s*(?:Just a moment|Attention Required|Access Denied|Forbidden|Robot Check|Security Verification|Verify you are human)|cf-chl-|\/cdn-cgi\/challenge-platform|id=["']challenge-form/i.test(text))throw Object.assign(Error(profile.source+' public access challenge'),{abortRetries:true,accessChallenge:true,status:packet.status,nativeResponseReceipt:receipt})
    check()
    if(packet.status===301||packet.status===302){url=redirects.get(url);continue}
    if(kind==='json'){let value;try{value=JSON.parse(text)}finally{check()}return value}
    return{status:packet.status,url:packet.url,html:text}
   }catch(error){caller?.throwIfAborted();if(terminal)throw terminal;if(admissionError){check();throw admissionError}check();throw error}
  }
  throw Error(profile.source+' configured redirect budget exhausted')
 }
 return{readPage,packets}
}
