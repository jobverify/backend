import { setTimeout as delay } from 'node:timers/promises'
import { types } from 'node:util'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { boundedDeclaredPublicRead } from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { CAREERS_URL, canonical, inspectNativeInventory, sha256 } from './nativeContract.js'

const check = (ok,message) => { if (!ok) throw Error('Brainvire current native inventory: '+message) }
const origin = new URL(CAREERS_URL).origin
// These versions provide page UI, application form behavior or analytics.
// Any changed or new client leaves the configured roster unverified.
const reviewedScripts = new Map([
  ['https://static.cloudflareinsights.com/beacon.min.js/vce701823e78c4301a35b7e07294d87301792088814092', '637381256384554e1cc3309a62fb238a51b83e7f10b2a56d8ba15dbc73ca762e'],
  [origin + '/wp-content/plugins/akismet/_inc/akismet-frontend.js?ver=1788779228', '9c5694d541bc0ecce9d203117d0ae57a34fa7a30859fcbd0fa603981e2f3f709'],
  [origin + '/wp-content/plugins/contact-form-7/includes/js/index.js?ver=6.1.7', 'ddcce687729cb358abf9d0d8e1217a097859be2b0d18c23d7c851b38c87bc9c0'],
  [origin + '/wp-content/plugins/contact-form-7/includes/swv/js/index.js?ver=6.1.7', '29fdd17a7002a2e1bbd9b33adafc53457c64006b5aca8f6e4dbf907de35433ca'],
  [origin + '/wp-content/themes/bricks-child/js/bv-replica.js?ver=1787726603', 'ffee4ed5c49f3125610d583bd61585794fd57611c95d7be8854099bf1459bdd1'],
  [origin + '/wp-content/themes/bricks/assets/js/bricks.min.js?ver=1787726603', 'b8d470f6699a88f454bfb2c7669ffb19ef7ef58cb8ec5a18620a06f41802956b'],
  [origin + '/wp-includes/js/dist/hooks.min.js?ver=f0f188028580e8dc1255', 'fc774906082b59dedcfc55b8ef127783b6d056578ff4586a8ebbdb81bbe286f1'],
  [origin + '/wp-includes/js/dist/i18n.min.js?ver=1dfe7db3940c23ea9216', '5083905862c2b7aa8a84c4f2313d359d2288fb25fbe1ff577fa7325eff2ed2d9'],
])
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
  const fetchPage = options.fetchPage || options.fetchImpl || globalThis.fetch
  const waitForRead = async () => {
    checkOwned()
    const remaining=interval-(Date.now()-previousRequest)
    if(remaining>0) await bounded(()=>delay(remaining,undefined,{signal}),signal,options.signal)
    checkOwned()
    previousRequest=Date.now()
  }
  const get=async()=>{
    await waitForRead()
    let html,rawSHA,http,response,streamOwnsBody=false
    try{
      if(options.fetchText && !options.fetchPage && !options.fetchImpl){
        html=await bounded(()=>options.fetchText(CAREERS_URL,{signal}),signal,options.signal)
        http={status:null,url:CAREERS_URL,bodyComplete:null,qualification:'injected-string-only;original-wire-metadata-unavailable'}
      }else{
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
  const verifyScript = async url => {
    await waitForRead()
    const receipt = await boundedDeclaredPublicRead(url, {
      signal, timeoutMs: 5000, overflowError: new Error('Brainvire careers client exceeded the response budget'),
      fetchImpl: async (address, init) => {
        const response = await fetchPage(address, { ...init, credentials: 'omit', cache: 'no-store' })
        await requireNativeHttpResponse(response, address, { context: 'Brainvire careers client', signal: init.signal, callerSignal: options.signal })
        return response
      },
    })
    return /^(?:text|application)\/(?:javascript|ecmascript)\b/i.test(receipt.headers['content-type'] ?? '')
      && sha256(Buffer.from(receipt.bodyBase64, 'base64')) === reviewedScripts.get(url)
  }
  try {
    const first=await get(), opening=inspectNativeInventory(first.html,{now})
    const last=await get(), closing=inspectNativeInventory(last.html,{now})
    checkOwned()
    const stable=inventory=>({...inventory,records:[...inventory.records].sort((a,b)=>a.jobId.localeCompare(b.jobId))})
    check(canonical(stable(opening))===canonical(stable(closing)),'native identities, content, dates, application or hiring scope changed during closing reconciliation')
    const currentIndia=opening.records.filter(job=>job.countryCode==='IN' && !job.closed && !job.expired)
    const rosterIssues = [...opening.rosterIssues]
    if (maxJobs < currentIndia.length) rosterIssues.push('caller-cap-after-full-reconciliation')
    if (!opening.reviewedRoster || !first.http.bodyComplete || !last.http.bodyComplete
      || opening.externalClients.length !== reviewedScripts.size || !opening.externalClients.every(url => reviewedScripts.has(url))) {
      rosterIssues.push('published-roster-declarations-unverified')
    }
    let verifiedPageClients = 0
    if (!rosterIssues.length) {
      for (const url of opening.externalClients) {
        try {
          if (await verifyScript(url)) {
            verifiedPageClients++
            continue
          }
        } catch {
          checkOwned()
        }
        rosterIssues.push('published-roster-client-unverified')
        break
      }
    }
    const complete = rosterIssues.length === 0
    const reasons = [...new Set([...opening.reasons, ...rosterIssues])]
    const evidence={...opening,reasons,closingReconciled:true,openingResponse:{sha256:first.sha256,observedAt:first.observedAt,http:first.http},closingResponse:{sha256:last.sha256,observedAt:last.observedAt,http:last.http},
      observedGlobalRecords:opening.records.length,confirmedIndiaRecords:currentIndia.length,
      confirmedForeignRecords:opening.records.filter(job=>job.countryCode && job.countryCode!=='IN').length,
      unresolvedCountryRecords:opening.records.filter(job=>!job.countryCode).length,fullEligibleIndiaRecords:0,
      rosterIssues, verifiedPageClients, configuredIndiaRosterComplete:complete,
      currentNativePageReconciled:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false}
    const jobs=currentIndia.slice(0,maxJobs).map(job=>({...job,source:'brainvire',link:job.applyUrl || job.sourceUrl,scrapedAt:now,
      sourceListingComplete:complete,sourceObservedIndiaJobCount:currentIndia.length,sourceObservedGlobalJobCount:opening.records.length}))
    Object.defineProperty(jobs,'nativeInventoryEvidence',{value:evidence,enumerable:false})
    Object.defineProperty(jobs,'nativeCollectionEvidence',{value:evidence,enumerable:false})
    checkOwned()
    return attachInventoryEvidence(jobs, {
      status: complete ? 'complete-inventory' : 'coverage-gap', surface: CAREERS_URL, firstParty: true,
      listingComplete: complete, lifecycleCleanupAllowed: false, pagesFetched: 2,
      reportedTotal: complete ? opening.records.length : null, indiaFacetCount: complete ? currentIndia.length : null,
      verifiedAt: last.observedAt, reason: complete
        ? 'Both reads reconciled the published roster and its role-specific application controls. The employer publishes role summaries.'
        : reasons.join('; '),
    })
  }catch(error){
    options.signal?.throwIfAborted()
    if(hasObservedHTTPError)throw observedHTTPError
    checkOwned();throw error
  } finally {clearTimeout(timer);controller.abort()}
}
