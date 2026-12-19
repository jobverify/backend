import {setTimeout as delay} from 'node:timers/promises'
import {types} from 'node:util'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {CORPORATE,BOARD,API,sha,failure,need,corporateProgramme,nativeBoard,nativeAPI} from './currentProgrammeData.js'
import {parseEightfoldJson as parseNativeJSON} from '../../scraper-support/utils/recruitmentEightfoldData.js'
import {disposeResponseBody} from '../../scraper-support/shared/responseBodyDisposal.js'
import {isHttpAccessChallenge} from '../../scraper-support/utils/fetch.js'

const ENTITY_BYTES=4*1024*1024,TOTAL_BYTES=12*1024*1024
const typedArray=Object.getPrototypeOf(Uint8Array.prototype)
const byteLength=Object.getOwnPropertyDescriptor(typedArray,'byteLength').get
const byteOffset=Object.getOwnPropertyDescriptor(typedArray,'byteOffset').get
const arrayBuffer=Object.getOwnPropertyDescriptor(typedArray,'buffer').get
const SECURITY=['content-security-policy','content-security-policy-report-only','x-content-type-options',
 'cross-origin-embedder-policy','cross-origin-opener-policy','cross-origin-resource-policy']
const SECURITY_PROFILE={
 [CORPORATE]:['6e0ab9265ebc40ec8f2d29247d7d4396b7e3a352fab7f6b29c3e3ce5581ebb05',null,'f495210addd4c5882999afa5e924569823b6f504f3c95c760b36a0e1ba9e633e',null,null,null],
 [BOARD]:['57755a728c840458183872d6bc8af36915c881cef4266d2ba1932fe4056b9b54',null,'f495210addd4c5882999afa5e924569823b6f504f3c95c760b36a0e1ba9e633e',null,null,null],
 [API]:[null,null,null,null,null,null],
}
const CURRENT_CORPORATE_CSP='8f9b90fee3762d9e4069f05aa9dc12d365c14bbdc6911d0096d734be57167d48'
const CURRENT_BOARD_CSP='8a7350ba2af649653477813202396790ac89d28f8240c590c1e17aaff376b864'
const header=(page,name)=>page.headers?.get?.(name)??page.headers?.[name]??null
const qualifyMediaType=(value,expected)=>{
 need(typeof value==='string','Original native MIME unavailable')
 const [media,...parameters]=value.split(';').map(part=>part.trim())
 need(media.toLowerCase()===expected,'Unexpected original native MIME')
 need(parameters.length<=1&&(!parameters.length||/^charset\s*=\s*(?:"utf-8"|utf-8)$/i.test(parameters[0])),
  'Unreviewed/ambiguous native MIME charset or decoding parameter')
}
const unreviewedResponseHeader=name=>['refresh','location','content-location','content-disposition','x-amzn-waf-action','x-sucuri-block'].includes(name)
 ||/(?:^|-)(?:authenticate|authentication-info|captcha|challenge|mitigated)(?:-|$)/i.test(name)||/^cf-chl(?:-|$)/i.test(name)
const limits=options=>{
 const source=options.sourceTimeoutMs??120000,request=options.requestTimeoutMs??20000,interval=options.requestIntervalMs??500
 need(Number.isSafeInteger(source)&&source>0&&source<=120000&&Number.isSafeInteger(request)&&request>0&&request<=20000
  &&Number.isSafeInteger(interval)&&interval>=0&&interval<=5000,'Invalid native deadline/pacing bound')
 need(options.maxRequests===undefined||Number.isSafeInteger(options.maxRequests)&&options.maxRequests>=6,'Six native opening/closing reads unavailable')
 need(options.maxPages===undefined||Number.isSafeInteger(options.maxPages)&&options.maxPages>=2,'Corporate/native page reserve unavailable')
 need(options.maxJobs===undefined||Number.isSafeInteger(options.maxJobs)&&options.maxJobs>0,'A caller job limit cannot qualify native zero')
 return {source,request,interval}
}
const ignore=fn=>{try{Promise.resolve(fn()).catch(()=>{})}catch{/* Disposal must not replace the original failure. */}}
const wait=(fn,signal,disposeLate)=>new Promise((resolve,reject)=>{
 let settled=false
 const detach=()=>signal.removeEventListener('abort',aborted)
 const aborted=()=>{if(!settled){settled=true;detach();reject(signal.reason)}}
 signal.addEventListener('abort',aborted,{once:true})
 if(signal.aborted){aborted();return}
 Promise.resolve().then(()=>{signal.throwIfAborted();return fn()}).then(value=>{
  if(settled||signal.aborted){if(disposeLate)ignore(()=>disposeLate(value));aborted();return}
  settled=true;detach();resolve(value)
 },error=>{if(!settled){settled=true;detach();reject(signal.aborted?signal.reason:error)}})
})

// Only API-published-programme zero is qualified here. India/unknown scope
// needs the separately preserved positive reader, never an empty promotion.
export async function readCurrentHuntressProgramme(options={}){
 options.signal?.throwIfAborted()
 const bound=limits(options),now=(options.now??(()=>new Date().toISOString()))()
 need(typeof options.readPage==='function','Original bounded native reader unavailable')
 need(typeof now==='string'&&Number.isFinite(Date.parse(now)),'Invalid native observation clock')
 const controller=new AbortController(),signal=options.signal?AbortSignal.any([options.signal,controller.signal]):controller.signal
 const started=performance.now(),expired=()=>new DOMException('Huntress source deadline exceeded','TimeoutError')
 const timer=setTimeout(()=>controller.abort(expired()),bound.source)
 const check=()=>{
  options.signal?.throwIfAborted()
  if(performance.now()-started>=bound.source&&!controller.signal.aborted)controller.abort(expired())
  signal.throwIfAborted()
 }
 const rawResponses=[],audit={source:'huntress',checkedAt:now,rawResponses,requests:0,nativeProgrammeRequests:0,
  sourceScopeComplete:false,companyGlobalScopeQualified:false,lifecycleCleanupAllowed:false,
  companyGlobalTotal:null,companyIndiaTotal:null,currentPublishedProgrammeComplete:false,
  ownRolePagesAcquired:false,ownRoleSchemaAcquired:false,applicationScreeningAcquired:false,applicationVisited:false,
  legalRegistryIdentityVerified:false,programmeQualification:{status:'held'},
  scope:'current-corporate-declared-Huntress-Greenhouse-API-published-programme-only',
  completenessLimit:'Complete published API fields and reconciled finite SSR posting identities/countries only. Own-role UI/schema, application availability and screening, registry legal identity and all other hiring programmes remain unqualified.'}
 let total=0,stage='opening-corporate'
 const admitted=new Set([CORPORATE,BOARD,API]),requestReserve=Math.min(options.maxRequests??8,8)
 const read=async url=>{
  check()
  need(admitted.has(url)&&rawResponses.length<requestReserve,'Unreviewed public URL or native request reserve exceeded')
  const receipt={requestedURL:url,method:'GET',requestedAt:new Date().toISOString(),stage};rawResponses.push(receipt)
  const requestStarted=performance.now(),request=new AbortController(),requestSignal=AbortSignal.any([signal,request.signal])
  const checkRequest=()=>{
   check()
   if(performance.now()-requestStarted>=bound.request&&!request.signal.aborted)request.abort(new DOMException('Huntress request deadline exceeded','TimeoutError'))
   requestSignal.throwIfAborted()
  }
  const deadline=setTimeout(()=>request.abort(new DOMException('Huntress request deadline exceeded','TimeoutError')),bound.request)
  let observedHTTPError
  const observeHeaders=page=>{
   need(page&&typeof page==='object','Original native response unavailable')
   Object.assign(receipt,{url:page.url,status:page.status,headers:page.headers&&Object.fromEntries(new Headers(page.headers)),completedAt:new Date().toISOString()})
   // Headers arriving after either absolute deadline are not an in-budget
   // physical denial. Caller cancellation always precedes local qualification.
   checkRequest()
   need(page.url===url,'Original native response URL identity changed')
   const challenge=isHttpAccessChallenge({headers:new Headers(receipt.headers)})
   if(page.status!==200||challenge){
    const error=failure('Native public HTTP '+page.status);error.status=page.status
    if(challenge||[401,402,403,406,407,429,451].includes(page.status))Object.assign(error,{failureKind:'blocked_or_access_denied',upstreamOutage:true,...(challenge?{accessChallenge:true}:{})})
    else if(page.status>=500)Object.assign(error,{failureKind:'network_or_timeout',upstreamOutage:true})
    observedHTTPError=error;throw error
   }
  }
  try{
   const page=await wait(()=>options.readPage(url,{method:'GET',cache:'no-store',redirect:'manual',credentials:'omit',
    signal:requestSignal,maxBodyBytes:Math.min(ENTITY_BYTES,TOTAL_BYTES-total),observeHeaders,checkDeadline:checkRequest}),requestSignal)
   observeHeaders(page)
   need(typeof page.bodyBase64==='string','Missing original raw native response body')
   need(page.bodyBase64.length<=Math.ceil(ENTITY_BYTES/3)*4,'Original native body byte bound exceeded')
   const bytes=Buffer.from(page.bodyBase64,'base64');total+=bytes.length
   need(bytes.toString('base64')===page.bodyBase64,'Invalid original raw native body encoding')
   need(bytes.length>0&&bytes.length<=ENTITY_BYTES&&total<=TOTAL_BYTES,'Original native entity/aggregate byte bound exceeded')
   Object.assign(receipt,{bodyBase64:page.bodyBase64,bodyBytes:bytes.length,bodySHA256:sha(bytes)})
   need(!Object.keys(receipt.headers||{}).some(unreviewedResponseHeader),'Unreviewed response redirect/download/authentication/challenge header')
   const securityHashes=SECURITY.map(name=>header(receipt,name)===null?null:sha(header(receipt,name)))
   const securityURL=url===BOARD+'?page=2'?BOARD:url
   const securityProfiles=securityURL===BOARD?[SECURITY_PROFILE[BOARD],['b17fdaf38f91345ae5a1821aca3e175eaabf2c5b0f49c8c69561b1e1841edfad',...SECURITY_PROFILE[BOARD].slice(1)],[CURRENT_BOARD_CSP,...SECURITY_PROFILE[BOARD].slice(1)]]
    :securityURL===CORPORATE?[SECURITY_PROFILE[CORPORATE],[CURRENT_CORPORATE_CSP,...SECURITY_PROFILE[CORPORATE].slice(1)]]:[SECURITY_PROFILE[securityURL]]
   need(securityProfiles.some(profile=>securityHashes.every((value,index)=>value===profile[index])),'Unreviewed native enforced/report-only CSP or security-header profile')
   receipt.securityProfile={enforcedCSPPresent:header(receipt,'content-security-policy')!==null,
    reportOnlyCSPPresent:header(receipt,'content-security-policy-report-only')!==null,
    headerSHA256:Object.fromEntries(SECURITY.map((name,index)=>[name,securityHashes[index]]))}
   qualifyMediaType(header(receipt,'content-type'),url===API?'application/json':'text/html')
   let text
   try{text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)}catch{throw failure('Original native UTF-8 invalid')}
   checkRequest()
   return {text,receipt}
  }catch(error){
   options.signal?.throwIfAborted()
   // An already admitted physical status survives only cleanup-time expiry.
   // Failed/late awaits without such an observation retain absolute deadlines.
   if(observedHTTPError)throw observedHTTPError
   checkRequest();throw error
  }finally{clearTimeout(deadline);request.abort()}
 }
 const closeSecurity=(opening,closing)=>{
  need(SECURITY.every(name=>header(opening.receipt,name)===header(closing.receipt,name)),'Closing native security/CSP authority changed')
 }
 try{
  const corporate=await read(CORPORATE),publisher=corporateProgramme(corporate.text);audit.publisher=publisher
  need(corporate.receipt.securityProfile.headerSHA256['content-security-policy']===(publisher.securityProfileCSP??SECURITY_PROFILE[CORPORATE][0]),'Incoherent corporate security/programme deployment')
  check()
  stage='opening-native-board'
  const boardPage=await read(BOARD),board=nativeBoard(boardPage.text,now);audit.nativeBoard=board
  need(board.securityProfileCSP===boardPage.receipt.securityProfile.headerSHA256['content-security-policy'],'Incoherent native security/programme deployment')
  let secondPage=null
  if(board.totalPages===2){
   need(requestReserve>=8,'Eight-read native page request reserve unavailable')
   need(options.maxPages===undefined||options.maxPages>=3,'Three native/corporate page reserve unavailable')
   need(options.maxJobs===undefined||options.maxJobs>=board.reportedTotal,'A caller job budget cannot qualify native zero')
   const url=BOARD+'?page=2';admitted.add(url);stage='opening-native-board-page2'
   secondPage=await read(url)
   const last=nativeBoard(secondPage.text,now,url)
   need(last.finitePagingDeployment===board.finitePagingDeployment&&last.page===2&&last.reportedTotal===board.reportedTotal
    &&last.securityProfileCSP===secondPage.receipt.securityProfile.headerSHA256['content-security-policy'],
   'Incoherent native second-page scope/security/deployment')
   const posts=[...board.posts,...last.posts],cards=[...board.cards,...last.cards]
   need(posts.length===board.reportedTotal&&new Set(posts.map(post=>post.id)).size===posts.length,'Incomplete/duplicate native paged posting union')
   board.pages=[{requestedURL:BOARD,model:board.model,posts:board.posts,cards:board.cards},{requestedURL:url,model:last.model,posts:last.posts,cards:last.cards}]
   board.posts=posts;board.cards=cards;board.literalPageReadURL=url
  }
  check()
  stage='opening-native-api'
  const apiPage=await read(API)
  try{audit.nativePayload=parseNativeJSON(apiPage.text);audit.nativeAPI=audit.nativePayload}
  catch(error){throw failure('Invalid full original native API JSON: '+error.message)}
  Object.assign(audit,{observedRecordCount:audit.nativePayload?.jobs?.length??null,observedVacancyCount:audit.nativePayload?.jobs?.length??null})
  const api=nativeAPI(apiPage.text,board,now)
  check()
  board.revisionDifferences=api.revisionDifferences
  Object.assign(audit,{nativeReportedTotal:api.value.meta.total,nativeEmployer:'Huntress Labs',nativeEmployerRegistryVerified:false,
   fullOriginalAPIPublishedFieldsRetained:true,SSRAndAPIRevisionsInterchangeable:false})
  stage='closing-native-api'
  const closingAPI=await read(API);closeSecurity(apiPage,closingAPI)
  need(closingAPI.receipt.bodySHA256===apiPage.receipt.bodySHA256,'Closing whole native API payload changed')
  if(secondPage){
   stage='closing-native-board-page2'
   const closingSecond=await read(BOARD+'?page=2');closeSecurity(secondPage,closingSecond)
   need(closingSecond.receipt.bodySHA256===secondPage.receipt.bodySHA256,'Closing whole native SSR second page changed')
  }
  stage='closing-native-board'
  const closingBoard=await read(BOARD);closeSecurity(boardPage,closingBoard)
  need(closingBoard.receipt.bodySHA256===boardPage.receipt.bodySHA256,'Closing whole native SSR programme changed')
  stage='closing-corporate'
  const closingCorporate=await read(CORPORATE),closingPublisher=corporateProgramme(closingCorporate.text)
  closeSecurity(corporate,closingCorporate)
  need(closingPublisher.canonicalSHA256===publisher.canonicalSHA256,'Closing corporate recruitment authority/programme changed')
  audit.corporateClosing={rawBodiesEqual:corporate.receipt.bodySHA256===closingCorporate.receipt.bodySHA256,
   reviewedRepresentationEqual:true,openingRawSHA256:corporate.receipt.bodySHA256,closingRawSHA256:closingCorporate.receipt.bodySHA256,
   openingVariant:publisher.variant,closingVariant:closingPublisher.variant,comparisonOnlyCanonicalSHA256:publisher.canonicalSHA256}
  const programmeRequests=secondPage?8:6
  Object.assign(audit,{requests:programmeRequests,nativeProgrammeRequests:programmeRequests,currentPublishedProgrammeComplete:true,nativeIndiaCount:0,
   wholeNativeAPIClosingUnchanged:true,wholeNativeBoardClosingUnchanged:true,currentCorporateAuthorityRechecked:true,
   programmeQualification:{status:'qualified-zero',kind:'API-published-finite-programme',reportedTotal:api.value.meta.total,indiaCount:0}})
  check()
  if(options.onAudit)await wait(()=>options.onAudit(structuredClone(audit)),signal)
  check()
  const jobs=[]
  attachSourceObservationEvidence(jobs,{source:'huntress',recordKind:'vacancy-rows',observedRecordCount:api.value.jobs.length,
   observedVacancyCount:api.value.jobs.length,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  return attachInventoryEvidence(jobs,{status:'complete-inventory',surface:BOARD,firstParty:true,listingComplete:true,
   lifecycleCleanupAllowed:false,pagesFetched:programmeRequests,reportedTotal:api.value.meta.total,indiaFacetCount:0,verifiedAt:now,
   reason:'Complete current Huntress API-published finite programme: every full native API record has explicit foreign country scope and reconciles with unfiltered '+(secondPage?'literal two-page':'single-page')+' native SSR identities; API/board and reviewed corporate authority close unchanged. Native employer Huntress Labs and original fields remain intact. Own-role UI, application screening, company-global scope and cleanup remain unqualified.'})
 }catch(error){
  options.signal?.throwIfAborted()
  Object.assign(audit,{requests:rawResponses.length,nativeProgrammeRequests:rawResponses.length,currentPublishedProgrammeComplete:false,
   programmeQualification:{status:'held',stage,code:error.code||error.name||'ERROR',message:String(error.message||error).slice(0,500)}})
  if(error&&typeof error==='object'&&Object.isExtensible(error)){
   if(!Object.hasOwn(error,'softFailure'))Object.assign(error,{softFailure:true,upstreamOutage:false,abortRetries:true,failureKind:'coverage_gap',lifecycleCleanupAllowed:false})
   Object.defineProperty(error,'nativeCollectionEvidence',{value:audit,configurable:true})
  }
  throw error
 }finally{clearTimeout(timer);controller.abort();options.signal?.throwIfAborted()}
}

export async function runCurrentHuntressProgramme(options={}){
 options.signal?.throwIfAborted();const bound=limits(options)
 need(typeof options.fetchImpl==='function'||typeof options.fetchPage==='function'||!options.fetchJson,'Parsed-only transport cannot prove original native responses')
 let next=0
 const fetcher=options.fetchImpl??globalThis.fetch
 return readCurrentHuntressProgramme({...options,readPage:async(url,init)=>{
  if(next>performance.now())await delay(next-performance.now(),undefined,{signal:init.signal})
  init.signal.throwIfAborted();next=performance.now()+bound.interval
  if(!options.fetchImpl&&options.fetchPage){
   const page=await wait(()=>options.fetchPage(url,init),init.signal)
   need(page&&typeof page.bodyBase64==='string','Injected response must retain original raw bytes')
   return page
  }
  const response=await wait(()=>fetcher(url,{method:'GET',redirect:'manual',credentials:'omit',cache:'no-store',signal:init.signal,
   headers:{Accept:url===API?'application/json':'text/html'}}),init.signal,value=>value?.body?.cancel())
  let reader,done=false
  try{
   // The outer owner records and qualifies original headers before any body
   // reader is acquired. Even a never-ending denied body is never consumed.
   init.observeHeaders(response)
   const chunks=[];let size=0
   if(response.body!==null){
    init.checkDeadline()
    reader=response.body.getReader()
    for(;;){
     init.checkDeadline()
     const chunk=await wait(()=>reader.read(),init.signal)
     init.checkDeadline()
     if(chunk.done){done=true;break}
     need(types.isUint8Array(chunk.value),'Original native response chunk is not a Uint8Array')
     const length=byteLength.call(chunk.value)
     need(length<=init.maxBodyBytes-size,'Streaming native response byte bound exceeded')
     size+=length;chunks.push(Buffer.from(new Uint8Array(arrayBuffer.call(chunk.value),byteOffset.call(chunk.value),length)))
    }
   }
   init.checkDeadline()
   return {url:response.url,status:response.status,headers:Object.fromEntries(response.headers),bodyBase64:Buffer.concat(chunks,size).toString('base64')}
  }catch(error){
   if(!reader&&!done)await disposeResponseBody(response,{signal:init.signal,bestEffort:true}).catch(()=>{})
   throw error
  }finally{
   if(reader&&!done)ignore(()=>reader.cancel(init.signal.reason))
   if(reader)ignore(()=>reader.releaseLock())
  }
 }})
}
