import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {attachInventoryEvidence,normalizeInventoryEvidence,readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {buildHttpError,isHttpAccessChallenge} from '../../scraper-support/utils/fetch.js'
import {collectNammaYatriNative, HOME_URL, EMPLOYER_URL} from './native.js'
import candidate from './catalog-candidate.json' with {type:'json'}

export const SOURCE='nammayatri', COMPANY='Namma Yatri'
const accessStatuses=new Set([401,402,403,406,407,429,451,999])
export const FIRST_PARTY_ROOT_URL='https://www.nammayatri.in/'
export const PROVIDER_METADATA={...candidate,modulePath:fileURLToPath(import.meta.url)}
export const createNammaYatriScraper=(defaults={})=>({async run(options={}) {
 const {fetchImpl=globalThis.fetch,signal,timeoutMs=30000,now=new Date(),onAudit}={...defaults,...options}
 const sourceNow=typeof now==='function'?now():now
 signal?.throwIfAborted()
 const controller=new AbortController(),retainedResponses=[]
 let pagesFetched=0,surface=HOME_URL,timer,onAbort
 const gap=(reason,cause)=>Object.assign(new Error('NammaYatri coverage gap: '+reason,{cause}),{
  code:'NAMMAYATRI_COVERAGE_GAP',source:SOURCE,partial:true,abortRetries:true,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,retainedResponses,
  inventoryEvidence:normalizeInventoryEvidence({status:'coverage-gap',surface,firstParty:false,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched,reportedTotal:null,indiaFacetCount:null,verifiedAt:sourceNow,reason}),
 })
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>60000)throw gap('Invalid aggregate request budget')
 const aborted=new Promise((_,reject)=>{
  onAbort=()=>{controller.abort(signal.reason);reject(signal.reason)}
  signal?.addEventListener('abort',onAbort,{once:true})
  timer=setTimeout(()=>{const error=gap('Aggregate source deadline exceeded');controller.abort(error);reject(error)},timeoutMs)
 })
 const collect=async()=>{
  const read=async url=>{
   surface=url;controller.signal.throwIfAborted()
   const response=await fetchImpl(url,{method:'GET',credentials:'omit',signal:controller.signal,redirect:'manual',headers:{Accept:'text/html,application/json'}})
   const cancelBody=reason=>{void Promise.resolve().then(()=>response.body?.cancel?.(reason)).catch(()=>{})}
   if(controller.signal.aborted)cancelBody(controller.signal.reason)
   controller.signal.throwIfAborted()
   const receipt={url,finalUrl:response.url,status:response.status,capturedAt:new Date().toISOString(),bodyComplete:false}
   retainedResponses.push(receipt)
   const location=response.headers?.get?.('location')
   const accountRedirect=location&&URL.canParse(location,url)&&/^\/(?:authwall|login|checkpoint|uas\/login)(?:\/|$)/i.test(new URL(location,url).pathname)
   const challenge=isHttpAccessChallenge(response)
   const accessFailure=accessChallenge=>{
    const http=buildHttpError(response,url)
    Object.assign(receipt,{terminal:true,accessChallenge,retryDelayMs:http.retryDelayMs??null})
    return Object.assign(gap(`Source access held at HTTP ${response.status}`,http),{status:response.status,httpStatus:response.status,requestUrl:url,
     softFailure:true,upstreamOutage:true,failureKind:'blocked_or_access_denied',accessChallenge,retryDelayMs:http.retryDelayMs??null})
   }
   if(challenge||accessStatuses.has(response.status)||accountRedirect){const error=accessFailure(challenge);cancelBody(error);throw error}
   if(response.url!==url){const error=gap('Source final URL changed');cancelBody(error);throw error}
   if(response.status!==200){const error=Object.assign(gap(`Source HTTP ${response.status}`),{status:response.status});cancelBody(error);throw error}
   let body
   if(response.body?.getReader){
    const reader=response.body.getReader(),chunks=[];let bytes=0
    const cancel=()=>{void reader.cancel(controller.signal.reason).catch(()=>{})}
    controller.signal.addEventListener('abort',cancel,{once:true})
    try{while(true){controller.signal.throwIfAborted();const {done,value}=await reader.read();controller.signal.throwIfAborted();if(done)break;bytes+=value.byteLength;if(bytes>4000000){void reader.cancel().catch(()=>{});throw gap('Source body exceeds bound')}chunks.push(value)}body=Buffer.concat(chunks).toString('utf8')}
    finally{controller.signal.removeEventListener('abort',cancel);reader.releaseLock()}
   }else body=await response.text()
   controller.signal.throwIfAborted()
   if(typeof body!=='string'||!body.trim()||Buffer.byteLength(body)>4000000)throw gap('Source body missing or exceeds bound')
   if(activeHead(body).titles.some(title=>/^(?:just a moment|request blocked|access denied|attention required|linkedin login|sign in|verify (?:that )?you are human)/i.test(title))
    || /\b(?:_cf_chl_opt|challenge-running|challenge-form)\b/i.test(body.slice(0,18000)))throw accessFailure(true)
   pagesFetched++;Object.assign(receipt,{body,bodyComplete:true,bodySHA256:createHash('sha256').update(body).digest('hex'),bytes:Buffer.byteLength(body)})
   return body
  }
  const {jobs, facts, firstParty, reason, surface:publisherSurface}=await collectNammaYatriNative({read,now:sourceNow})
  const result=attachInventoryEvidence(jobs,{status:jobs.length?'discovery-only':'coverage-gap',surface:publisherSurface??EMPLOYER_URL,firstParty,
   listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched,reportedTotal:null,indiaFacetCount:null,verifiedAt:sourceNow,reason})
  const audit={retainedResponses,...facts,lifecycleCleanupAllowed:false}
  Object.defineProperty(result,'nativeCollectionEvidence',{value:audit})
  if(typeof onAudit==='function')await onAudit(audit)
  return result
 }
 try{return await Promise.race([collect(),aborted])}
 catch(error){if(signal?.aborted)throw signal.reason;if(error?.code==='NAMMAYATRI_COVERAGE_GAP')throw error;throw gap('Native source transport, body or inventory unavailable',error)}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',onAbort);controller.abort()}
}})
export const run=async(options={})=>createNammaYatriScraper(options).run(options)
if(process.argv[1]?.replaceAll('\\','/').endsWith('/scraper/nammayatri/script.js')){
 const jobs=await run()
 if(readInventoryEvidence(jobs)?.listingComplete!==true){console.error(readInventoryEvidence(jobs)?.reason);process.exitCode=1}
}
