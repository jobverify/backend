import { setTimeout as delay } from 'node:timers/promises'
import { types } from 'node:util'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { boundedDeclaredPublicRead } from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { CAREERS_URL, canonical, inspectNativeInventory, sha256 } from './nativeContract.js'

const check = (ok,message) => { if (!ok) throw Error('Brainvire current native inventory: '+message) }
const maxBytes=3000000
const byteLength=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Uint8Array.prototype),'byteLength').get
const ignore=operation=>{try{Promise.resolve(operation()).catch(()=>{})}catch{}}
const dispose=(response,reason)=>ignore(()=>disposeResponseBody(response,{bestEffort:true,reason}))
const checkSignal=(signal,caller)=>{caller?.throwIfAborted();signal.throwIfAborted()}
const bounded = (operation,signal,caller,disposeLate) => new Promise((resolve,reject) => {
  let settled=false,failure
  const cleanup=()=>signal.removeEventListener('abort',abort)
  const fail=reason=>{if(settled)return;settled=true;failure=reason;cleanup();reject(reason)}
  const abort=()=>fail(caller?.aborted?caller.reason:signal.reason)
  signal.addEventListener('abort',abort,{once:true})
  try{checkSignal(signal,caller)}catch(error){fail(error);return}
  Promise.resolve().then(()=>{checkSignal(signal,caller);return operation()}).then(value=>{
    if(settled){if(disposeLate)ignore(()=>disposeLate(value,failure));return}
    try{checkSignal(signal,caller)}catch(error){fail(error);if(disposeLate)ignore(()=>disposeLate(value,error));return}
    settled=true;cleanup();resolve(value)
  },error=>{if(settled)return;try{checkSignal(signal,caller)}catch(reason){error=reason}fail(error)})
})

// Reuse the bounded original-entity reader and apply this source's existing
// stricter ceiling before it copies any over-budget chunk. No publisher code runs.
const streamEntity=async(response,body,signal)=>{
  let readerOwned=false,bodyCancelled=false
  const cancelUnread=reason=>{
    if(body===null||readerOwned||bodyCancelled)return
    bodyCancelled=true;return body.cancel(reason)
  }
  const limited={status:response.status,url:response.url,headers:response.headers??new Headers(),body:body===null?null:{getReader(){
    const reader=body.getReader();readerOwned=true;let bytes=0
    return {async read(){
      const chunk=await reader.read()
      if(!chunk.done){
        check(types.isUint8Array(chunk.value),'invalid native response byte chunk')
        bytes+=byteLength.call(chunk.value)
        check(bytes<=maxBytes,'invalid or oversized native response')
      }
      return chunk
    },cancel:reason=>reader.cancel(reason),releaseLock:()=>reader.releaseLock()}
  },cancel:cancelUnread}}
  try{
    const page=await boundedDeclaredPublicRead(CAREERS_URL,{signal,fetchImpl:async()=>limited,
      overflowError:Error('Brainvire current native inventory: original native entity byte budget exceeded')})
    const bytes=Buffer.from(page.bodyBase64,'base64')
    return {html:new TextDecoder('utf8',{fatal:true}).decode(bytes),sha256:sha256(bytes),bytes:bytes.length}
  }catch(error){ignore(()=>cancelUnread(error));throw error}
}
export async function runNativeBrainvire(options={}) {
  options.signal?.throwIfAborted()
  const maxJobs=options.maxJobs ?? Infinity, timeoutMs=options.timeoutMs ?? 45000
  check(maxJobs === Infinity || Number.isSafeInteger(maxJobs) && maxJobs >= 0,'invalid caller cap')
  check(Number.isSafeInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 180000,'invalid bounded deadline')
  const interval=options.requestIntervalMs ?? 1000
  check(Number.isSafeInteger(interval) && interval >= 0 && (interval >= 1000 || options.fetchPage || options.fetchImpl || options.fetchText),'invalid public request pacing')
  const now=typeof options.now === 'function' ? options.now() : options.now || new Date().toISOString()
  check(Number.isFinite(Date.parse(now)),'invalid check time')
  const started=performance.now(),deadlineReason=Error('Brainvire source deadline exceeded')
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(deadlineReason),timeoutMs)
  const signal=options.signal ? AbortSignal.any([options.signal,controller.signal]) : controller.signal
  const checkOwned=()=>{
    options.signal?.throwIfAborted()
    if(performance.now()-started>=timeoutMs&&!controller.signal.aborted)controller.abort(deadlineReason)
    signal.throwIfAborted()
  }
  let observedHTTPError,hasObservedHTTPError=false
  let previousRequest=0
  const get=async()=>{
    checkOwned()
    const remaining=interval-(Date.now()-previousRequest)
    if(remaining>0) await bounded(()=>delay(remaining,undefined,{signal}),signal,options.signal)
    checkOwned();previousRequest=Date.now()
    let html,rawSHA,http,response,streamOwnsBody=false
    try{
      if(options.fetchText && !options.fetchPage && !options.fetchImpl){
        html=await bounded(()=>options.fetchText(CAREERS_URL,{signal}),signal,options.signal)
        http={status:null,url:CAREERS_URL,bodyComplete:null,qualification:'injected-string-only;original-wire-metadata-unavailable'}
      }else{
        const fetchPage=options.fetchPage || options.fetchImpl || globalThis.fetch
        response=await bounded(()=>fetchPage(CAREERS_URL,{method:'GET',signal,redirect:'manual',credentials:'omit',headers:{Accept:'text/html'}}),signal,options.signal,dispose)
        checkOwned()
        const status=response.status,url=response.url,providedHeaders=response.headers
        const headers=typeof providedHeaders?.get==='function'?providedHeaders:new Headers(providedHeaders??{})
        try{await requireNativeHttpResponse({status,url,headers,body:null},CAREERS_URL,
          {context:'Brainvire current native read',signal,callerSignal:options.signal??null})}
        catch(error){observedHTTPError=error;hasObservedHTTPError=true;throw error}
        checkOwned()
        const mime=headers?.get?.('content-type')??headers?.['content-type']
        check(!mime || /text\/html/i.test(mime),'native response content type changed')
        const body=response.body
        if(body!==undefined){
          check(body===null||typeof body.getReader==='function','native response stream unavailable')
          streamOwnsBody=true
          const entity=await streamEntity({status,url,headers},body,signal)
          html=entity.html;rawSHA=entity.sha256
          http={status,url,contentType:mime??null,bytes:entity.bytes,bodyComplete:true,qualification:'bounded-complete-original-entity;source-three-million-byte-streaming-ceiling'}
        }else{
          check(options.fetchPage||options.fetchImpl,'original native response stream unavailable')
          html=await bounded(()=>{const method=response.text;checkOwned();return Reflect.apply(method,response,[])},signal,options.signal)
          http={status,url,contentType:mime??null,bodyComplete:null,qualification:'injected-text-response;original-wire-entity-unavailable'}
        }
      }
      checkOwned()
      check(typeof html === 'string' && Buffer.byteLength(html) <= maxBytes,'invalid or oversized native response')
      return {html,sha256:rawSHA??sha256(html),observedAt:new Date().toISOString(),http}
    }catch(error){
      if(response&&!streamOwnsBody)dispose(response,error)
      options.signal?.throwIfAborted()
      if(hasObservedHTTPError)throw observedHTTPError
      checkOwned();throw error
    }
  }
  try {
    const first=await get(), opening=inspectNativeInventory(first.html,{now})
    const last=await get(), closing=inspectNativeInventory(last.html,{now})
    checkOwned()
    const stable=inventory=>({...inventory,records:[...inventory.records].sort((a,b)=>a.jobId.localeCompare(b.jobId))})
    check(canonical(stable(opening))===canonical(stable(closing)),'native identities, content, dates, application or hiring scope changed during closing reconciliation')
    const currentIndia=opening.records.filter(job=>job.countryCode==='IN' && !job.closed && !job.expired)
    const reasons=[...opening.reasons,...(maxJobs<currentIndia.length?['caller-cap-after-full-reconciliation']:[])]
    const evidence={...opening,reasons,closingReconciled:true,openingResponse:{sha256:first.sha256,observedAt:first.observedAt,http:first.http},closingResponse:{sha256:last.sha256,observedAt:last.observedAt,http:last.http},
      observedGlobalRecords:opening.records.length,confirmedIndiaRecords:currentIndia.length,
      confirmedForeignRecords:opening.records.filter(job=>job.countryCode && job.countryCode!=='IN').length,
      unresolvedCountryRecords:opening.records.filter(job=>!job.countryCode).length,fullEligibleIndiaRecords:0,
      currentNativePageReconciled:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false}
    const jobs=currentIndia.slice(0,maxJobs).map(job=>({...job,source:'brainvire',link:job.applyUrl || job.sourceUrl,scrapedAt:now,sourceObservedIndiaJobCount:currentIndia.length,sourceObservedGlobalJobCount:opening.records.length}))
    Object.defineProperty(jobs,'nativeInventoryEvidence',{value:evidence,enumerable:false})
    Object.defineProperty(jobs,'nativeCollectionEvidence',{value:evidence,enumerable:false})
    checkOwned()
    return attachInventoryEvidence(jobs,{status:'coverage-gap',surface:CAREERS_URL,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:2,reportedTotal:null,indiaFacetCount:null,verifiedAt:now,reason:reasons.join(';')})
  }catch(error){
    options.signal?.throwIfAborted()
    if(hasObservedHTTPError)throw observedHTTPError
    checkOwned();throw error
  } finally {clearTimeout(timer);controller.abort()}
}
