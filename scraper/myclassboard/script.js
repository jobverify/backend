import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {disposeResponseBody} from '../../scraper-support/shared/responseBodyDisposal.js'
import {buildHttpError,isHttpAccessChallenge} from '../../scraper-support/utils/fetch.js'
import {attachInventoryEvidence,normalizeInventoryEvidence,readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {CORPORATE_HOME,CORPORATE_CAREERS,ATS_ROOT,IDENTIFIER,EMPLOYER,APPLICATION_CLIENT,EMBED_CLIENT,ACTIVE_FEED,
 readCorporatePublication,verifyDetail,mapNative,verifyApplication,buildLocationCountryReferences} from './native.js'
import {document} from '../../scraper-support/shared/rmkNativePairHtml.js'
import candidate from './catalog-candidate.json' with {type:'json'}

export const SOURCE='myclassboard', COMPANY='MyClassboard'
const verifiedEmbedSHA256='176878893ddcd1a0dabb3b84d1c8a98bde7c16c6ace1af2871db06c741fa022b'
const verifiedApplicationSHA256='e2585ba1c4a259792330b7524042e3376994836454234a6da414eb1eeaaf315f'
const accessStatuses=new Set([401,402,403,406,407,429,451])
const hash=body=>createHash('sha256').update(body).digest('hex')
export const FIRST_PARTY_CAREERS_URL='https://www.myclassboard.com/careers/'
export const PROVIDER_METADATA={...candidate,modulePath:fileURLToPath(import.meta.url)}
export const createMyClassboardScraper=(defaults={})=>({async run(options={}) {
 const {fetchImpl=globalThis.fetch,signal,timeoutMs=60000,now=new Date()}={...defaults,...options}
 const sourceNow=typeof now==='function'?now():now
 signal?.throwIfAborted()
 const controller=new AbortController(),retainedResponses=[]
 let pagesFetched=0,surface=CORPORATE_HOME,timer,onAbort
 const gap=(reason,cause)=>Object.assign(new Error('MyClassboard coverage gap: '+reason,{cause}),{
  code:'MYCLASSBOARD_COVERAGE_GAP',sourceListingComplete:false,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
  abortRetries:true,softFailure:true,retainedResponses,
  inventoryEvidence:normalizeInventoryEvidence({status:'coverage-gap',surface,firstParty:true,listingComplete:false,pagesFetched,reportedTotal:null,indiaFacetCount:null,verifiedAt:new Date().toISOString(),reason}),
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
   const cancel=reason=>{void disposeResponseBody(response,{bestEffort:true,reason}).catch(()=>{})}
   if(controller.signal.aborted)cancel(controller.signal.reason)
   controller.signal.throwIfAborted()
   const receipt={url,finalUrl:response.url,status:response.status,capturedAt:new Date().toISOString(),bodyComplete:false}
   retainedResponses.push(receipt);pagesFetched++
   const accessFailure=accessChallenge=>{
    const native=buildHttpError(response,url)
    return Object.assign(gap(`Source access restricted by HTTP ${response.status}`,native),{
     status:response.status,httpStatus:response.status,accessChallenge,retryDelayMs:native.retryDelayMs??null,
     upstreamOutage:true,failureKind:'blocked_or_access_denied',
    })
   }
   const challenge=isHttpAccessChallenge(response)
   if(challenge||accessStatuses.has(response.status)){const error=accessFailure(challenge);cancel(error);throw error}
   if(response.status!==200||response.url!==url){
    const error=Object.assign(gap('Source HTTP failure or final URL changed'),{status:response.status})
    cancel(error);throw error
   }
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
   if(/<title[^>]*>\s*(?:Just a moment|Access denied|Attention required)|\b_?cf_chl_opt\b/i.test(body.slice(0,18000)))throw accessFailure(true)
   Object.assign(receipt,{bodyComplete:true,bodySHA256:hash(body),bodyBytes:Buffer.byteLength(body)})
   if(!url.startsWith(ATS_ROOT+'applyjob/'))receipt.body=body
   return body
  }
  const home=await read(CORPORATE_HOME),careers=await read(CORPORATE_CAREERS)
  const {rows:cards,current}=readCorporatePublication(home,careers)
  const shell=await read(current?ATS_ROOT:ATS_ROOT.slice(0,-1))
  const scripts=document(shell).nodes(n=>n.tag==='script').map(n=>n.raw||'').join('\n')
  const docPath=scripts.match(/fetch\('([^']+)'\)/)?.[1]
  if(!docPath?.startsWith('/ats/documents/'+IDENTIFIER+'/careerportal/')||!docPath.endsWith('.html'))throw gap('Native Keka document handoff changed')
  const portal=await read(new URL(docPath,ATS_ROOT).href)
  if(!portal.includes("identifier: '"+IDENTIFIER+"'")||!portal.includes("domain: '"+ATS_ROOT+"'"))throw gap('Native tenant configuration changed')
  if(current){
   const portalDocument=document(portal)
   const embed=portalDocument.nodes(n=>n.tag==='script'&&n.attrs.src===EMBED_CLIENT)
   if(embed.length!==1||hash(await read(EMBED_CLIENT))!==verifiedEmbedSHA256)throw gap('Current native public roster client changed')
  }
  const info=JSON.parse(await read(ATS_ROOT+'api/organization/default/careerportalinfo'))
  if(info.name!==EMPLOYER||info.shortName!==EMPLOYER||info.careersPortalDomain!=='mcb.keka.com'||info.companyWebsite!=='https://www.myclassboard.com/')throw gap('Exact native employer identity changed')
  const group=JSON.parse(await read(ATS_ROOT+'api/embedjobs/grouplinkstatus/'+IDENTIFIER))
  if(group.isGroupLinked!==false)throw gap('Unreviewed grouped employer scope')
  const rows=JSON.parse(await read(ACTIVE_FEED))
  if(!Array.isArray(rows)||rows.some(r=>!Number.isSafeInteger(r?.id)||r.id<=0||typeof r.title!=='string'||!r.title.trim())||new Set(rows.map(r=>r.id)).size!==rows.length||rows.length>200)throw gap('Native active inventory malformed or outside request bound')
  const locationCountryReferences=buildLocationCountryReferences(rows),jobs=[],exclusions=[]
  let verifiedApplicationClient=false,accessHold=null,closingNativeCount=null
  for(const row of rows){
   const job=mapNative(row,null,{now:sourceNow,locationCountryReferences})
   if(!job){exclusions.push({id:String(row.id),title:row.title,reason:'explicit-India-country-unproven',nativePostingDate:row.publishedOn});continue}
   try{
    const detail=await read(job.sourceUrl)
    const description=verifyDetail(detail,row)
    if(current&&!description)throw Error('Substantive public role description unavailable')
    if(current&&document(detail).nodes(n=>n.tag==='script'&&n.attrs.src===APPLICATION_CLIENT).length!==1){
     throw Error('Public role application client declaration changed')
    }
    if(!verifiedApplicationClient){
     const client=await read(APPLICATION_CLIENT)
     if(hash(client)!==verifiedApplicationSHA256||!client.includes('applyjob/${e[t-1]}')
      ||!client.includes('$("#apply-job").on("click"')||!client.includes('window.location.href=applyJobUrl'))throw gap('Native application button route changed')
     verifiedApplicationClient=true
    }
    verifyApplication(await read(job.applyUrl),row)
    jobs.push(mapNative(row,description,{now:sourceNow,locationCountryReferences}))
   }catch(error){
    if(error.failureKind==='blocked_or_access_denied'){
     if(!jobs.length)throw error
     accessHold={status:error.status,failureKind:error.failureKind,retryDelayMs:error.retryDelayMs};break
    }
    if(!current||controller.signal.aborted||error.code==='MYCLASSBOARD_COVERAGE_GAP'&&error.status!==404)throw error
    exclusions.push({id:String(row.id),title:row.title,reason:'native-role-detail-or-application-unverified',error:error.message})
   }
  }
  if(current&&!accessHold){
   try{
    const closing=JSON.parse(await read(ACTIVE_FEED))
    if(JSON.stringify(closing)!==JSON.stringify(rows))throw gap('Native active inventory changed during collection')
    closingNativeCount=closing.length
   }catch(error){
    if(error.failureKind!=='blocked_or_access_denied'||!jobs.length)throw error
    accessHold={status:error.status,failureKind:error.failureKind,retryDelayMs:error.retryDelayMs}
   }
  }
  const nativeIds=new Set(rows.map(row=>String(row.id)))
  const corporateOnlyCards=cards.filter(card=>!nativeIds.has(card.id)).map(card=>card.id)
  const reason=accessHold?`The exact native source returned HTTP ${accessHold.status} before complete collection. Company-wide vacancy totals remain unknown.`
   :'The exact MyClassboard Keka tenant supplies the current role details and application pages. Corporate cards differ from the native roster and some roles lack country evidence. Wider vacancy totals remain unknown.'
  const result=attachInventoryEvidence(jobs,{status:'discovery-only',surface:ATS_ROOT,firstParty:true,listingComplete:false,pagesFetched,reportedTotal:null,indiaFacetCount:null,verifiedAt:sourceNow,reason,lifecycleCleanupAllowed:false})
  Object.defineProperty(result,'nativeCollectionEvidence',{value:{retainedResponses,nativeRecordCount:rows.length,closingNativeCount,
   corporateCardCount:cards.length,corporateOnlyCards,exclusions,accessHold,lifecycleCleanupAllowed:false}})
  attachSourceObservationEvidence(result,{source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:rows.length,
   observedVacancyCount:rows.length,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
  return result
 }
 try{return await Promise.race([collect(),aborted])}
 catch(error){if(signal?.aborted)throw signal.reason;if(error?.code==='MYCLASSBOARD_COVERAGE_GAP')throw error;throw gap('Native source transport, body or inventory unavailable',error)}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',onAbort);controller.abort()}
}})
export const run=async(options={})=>createMyClassboardScraper(options).run(options)
if(process.argv[1]?.replaceAll('\\','/').endsWith('/scraper/myclassboard/script.js')){
 const jobs=await run()
 if(readInventoryEvidence(jobs)?.listingComplete!==true){console.error(readInventoryEvidence(jobs)?.reason);process.exitCode=1}
}
