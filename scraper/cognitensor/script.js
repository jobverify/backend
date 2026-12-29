import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {buildHttpError,isHttpAccessChallenge} from '../../scraper-support/utils/fetch.js'
import {attachInventoryEvidence,normalizeInventoryEvidence,readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {collectCogniTensorNative, CAREERS_URL} from './native.js'
import candidate from './catalog-candidate.json' with {type:'json'}

export const SOURCE='cognitensor', COMPANY='CogniTensor'
const accessStatuses=new Set([401,402,403,406,407,429,451,999])
export const FIRST_PARTY_ROOT_URL='https://www.cognitensor.com/'
export const PROVIDER_METADATA={...candidate,modulePath:fileURLToPath(import.meta.url)}
export const createCogniTensorScraper=(defaults={})=>({async run(options={}) {
 const {fetchImpl=globalThis.fetch,signal,timeoutMs=30000,now=new Date()}={...defaults,...options}
 const sourceNow=typeof now==='function'?now():now
 signal?.throwIfAborted()
 const controller=new AbortController(),retainedResponses=[]
 let pagesFetched=0,surface=CAREERS_URL,timer,onAbort
 const gap=(reason,cause)=>Object.assign(new Error('CogniTensor coverage gap: '+reason,{cause}),{
  code:'COGNITENSOR_COVERAGE_GAP',source:SOURCE,partial:true,abortRetries:true,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,retainedResponses,
  inventoryEvidence:normalizeInventoryEvidence({status:'coverage-gap',surface,firstParty:false,listingComplete:false,pagesFetched,reportedTotal:null,indiaFacetCount:null,verifiedAt:new Date().toISOString(),reason}),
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
   retainedResponses.push(receipt);pagesFetched++
   const failAccess=accessChallenge=>{
    const http=buildHttpError(response,url)
    receipt.accessChallenge=accessChallenge
    receipt.retryDelayMs=http.retryDelayMs??null
    return Object.assign(gap(`Source access restricted by HTTP ${response.status}`,http),{
     status:response.status,httpStatus:response.status,accessChallenge,retryDelayMs:receipt.retryDelayMs,
     softFailure:true,upstreamOutage:true,failureKind:'blocked_or_access_denied',
    })
   }
   const challenge=isHttpAccessChallenge(response)
   if(challenge||accessStatuses.has(response.status)){const error=failAccess(challenge);cancelBody(error);throw error}
   if(response.url!==url){const error=gap('Source final URL changed');cancelBody(error);throw error}
   if(response.status!==200){const error=Object.assign(gap('Source HTTP failure'),{status:response.status});cancelBody(error);throw error}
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
   if(/<title[^>]*>\s*(?:Just a moment|Access denied|Attention required|LinkedIn Login)|\b_?cf_chl_opt\b/i.test(body.slice(0,18000)))throw failAccess(true)
   Object.assign(receipt,{body,bodyComplete:true,bodySHA256:createHash('sha256').update(body).digest('hex')})
   return body
  }
  const {jobs, facts, firstParty, surface:publicSurface, reason}=await collectCogniTensorNative({read,now:sourceNow})
  const result=attachInventoryEvidence(jobs,{status:'discovery-only',surface:publicSurface,firstParty,listingComplete:false,pagesFetched,reportedTotal:null,indiaFacetCount:null,verifiedAt:sourceNow,lifecycleCleanupAllowed:false,reason})
  Object.defineProperty(result,'nativeCollectionEvidence',{value:{retainedResponses,...facts,lifecycleCleanupAllowed:false}})
  return result
 }
 try{return await Promise.race([collect(),aborted])}
 catch(error){if(signal?.aborted)throw signal.reason;if(error?.code==='COGNITENSOR_COVERAGE_GAP')throw error;throw gap('Native source transport, body or inventory unavailable',error)}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',onAbort);controller.abort()}
}})
export const run=async(options={})=>createCogniTensorScraper(options).run(options)
if(process.argv[1]?.replaceAll('\\','/').endsWith('/scraper/cognitensor/script.js')){
 const jobs=await run()
 if(readInventoryEvidence(jobs)?.listingComplete!==true){console.error(readInventoryEvidence(jobs)?.reason);process.exitCode=1}
}
