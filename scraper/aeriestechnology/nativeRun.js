import {CORPORATE,BOARD,API,CONTROLLER,MAIN,TEMPLATE,verifyAeriesBinding,readAeriesRows,nativeRoleUrl,validateAeriesDetail} from './nativeContract.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {aeriesUnfilteredRequestBody,inspectAeriesEmptyRound} from './currentEmpty20261207.js'
import {AERIES_ZOHO_BOARD,hasAeriesZohoHandoff,runAeriesCurrentZoho} from './currentZoho20261229.js'
import {createHash} from 'node:crypto'
const check=(ok,message)=>{if(!ok)throw new Error('Aeries current native inventory: '+message)}
export async function runNativeAeries(options={}){
 options.signal?.throwIfAborted()
 const {fetchImpl=globalThis.fetch}=options,timeoutMs=options.timeoutMs??120000,cap=options.maxJobs??Infinity
 check(Number.isInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=180000,'Invalid bounded deadline')
 check(cap===Infinity||Number.isInteger(cap)&&cap>=0,'Invalid job cap')
 const now=(()=>{try{return typeof options.now==='function'?options.now():options.now??new Date().toISOString()}finally{options.signal?.throwIfAborted()}})();check(Number.isFinite(Date.parse(now)),'Invalid check time')
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(new Error('Aeries source deadline')),timeoutMs),signal=options.signal?AbortSignal.any([options.signal,controller.signal]):controller.signal
 const abort=()=>{if(signal.aborted)throw signal.reason}
 async function bounded(fn){abort();let listener;try{return await Promise.race([Promise.resolve().then(()=>{abort();return fn()}),new Promise((_,reject)=>{listener=()=>reject(signal.reason);signal.addEventListener('abort',listener,{once:true})})])}finally{signal.removeEventListener('abort',listener);abort()}}
 function readBody(response,kind){const method=response[kind];abort();return Reflect.apply(method,response,[])}
 const receipts=[];let retainEmptyReceipts=true
 const denied=(url,status)=>Object.assign(new Error('Aeries public recruitment access blocked'),{
  failureKind:'blocked_or_access_denied',abortRetries:true,requestedUrl:url,status,lifecycleCleanupAllowed:false,
 })
 async function get(url,requestBody){
  const method=requestBody?'POST':'GET'
  const response=await bounded(()=>fetchImpl(url,{signal,redirect:'manual',credentials:'omit',method,
   headers:{Accept:'text/html,application/json,application/javascript',...(requestBody?{'Content-Type':'application/json;charset=UTF-8'}:{})},
   ...(requestBody?{body:requestBody}:{})}))
  if([401,403,406,407,429,451].includes(response.status)||response.headers?.get?.('cf-mitigated')==='challenge'
   ||response.headers?.get?.('x-amzn-waf-action')==='challenge')throw denied(url,response.status)
  check(response.status===200&&response.url===url,'Native HTTP status or URL changed')
  const text=await bounded(()=>readBody(response,'text'))
  check(typeof text==='string'&&text.length<8000000,'Native response exceeds bounded content contract')
  if(/<title[^>]*>\s*(?:Just a moment|Access Denied|Forbidden)\b|\bcf-chl-|\bchallenge-platform\b/i.test(text))throw denied(url,response.status)
  if(retainEmptyReceipts)receipts.push({requestedUrl:url,url:response.url,method,requestBody:requestBody??null,
   status:response.status,decodedTextSHA256:createHash('sha256').update(text).digest('hex'),bodyText:text})
  return text
 }
 async function payload(){try{return JSON.parse(await get(API,aeriesUnfilteredRequestBody))}catch(error){abort();throw new Error('Aeries native listing failed: '+error.message,{cause:error})}}
 async function authority(corporate){return{corporate:corporate??await get(CORPORATE),board:await get(BOARD),controller:await get(CONTROLLER),main:await get(MAIN),template:await get(TEMPLATE)}}
 try{
  const openingCorporate=await get(CORPORATE)
  if(hasAeriesZohoHandoff(openingCorporate)){
   retainEmptyReceipts=false;receipts.length=0
   return await runAeriesCurrentZoho({fetchImpl,signal,now:new Date(now).toISOString(),cap})
  }
  check(!openingCorporate.includes(AERIES_ZOHO_BOARD),'Current Zoho handoff requires the verified corporate publisher')
  const openingAuthority=await authority(openingCorporate),{corporate,board,controller:controllerCode,main,template}=openingAuthority
  verifyAeriesBinding(corporate,board,controllerCode,main,template)
  const initial=await payload()
  if(initial?.d===''){
   const opening=inspectAeriesEmptyRound(openingAuthority,initial),closingAuthority=await authority()
   const closing=inspectAeriesEmptyRound(closingAuthority,await payload())
   check(JSON.stringify(opening.contract)===JSON.stringify(closing.contract),'Native empty protocol changed during collection')
   abort()
   const jobs=attachInventoryEvidence([],{status:'verified-empty',surface:API,firstParty:true,listingComplete:true,lifecycleCleanupAllowed:false,pagesFetched:receipts.length,reportedTotal:0,indiaFacetCount:0,verifiedAt:now,reason:'reviewed-current-unfiltered-empty-wrapper-and-stable-closing-authority'})
   attachSourceObservationEvidence(jobs,{source:'aeriestechnology',recordKind:'vacancy-rows',observedRecordCount:0,observedVacancyCount:0,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
   Object.defineProperty(jobs,'nativeCollectionEvidence',{configurable:true,value:{...jobs.nativeCollectionEvidence,
    scope:'configured-officially-declared-public-TalentRecruit-board',verifiedEmpty:true,nativePublishedTotal:null,
    nativeOpeningModel:opening,nativeClosingModel:closing,closingNativeEmptyContractMatches:true,
    closingWholeAuthorityTextMatches:Object.fromEntries(Object.keys(openingAuthority).map(key=>[key,openingAuthority[key]===closingAuthority[key]])),
    lifecycleCleanupAllowed:false,browserEquivalenceComplete:false,applicationSubmitted:false,retainedResponses:receipts}})
   return jobs
  }
  // Full role pages keep their existing bounded processing; the additional raw
  // authority receipts are needed only for the reviewed empty-response branch.
  retainEmptyReceipts=false;receipts.length=0
  const rows=readAeriesRows(initial,{now}),jobs=[]
  for(let start=0;start<rows.length;start+=2)jobs.push(...await Promise.all(rows.slice(start,start+2).map(async row=>validateAeriesDetail(await get(nativeRoleUrl(row)),row,{now}))))
  check(new Set(jobs.map(j=>j.nativeDisplayJobId)).size===jobs.length,'Duplicate native display job identity')
  const current=readAeriesRows(await payload(),{now});check(JSON.stringify(rows)===JSON.stringify(current),'Native full inventory changed during detail collection')
  const missing=jobs.some(j=>!j.sourceDetailComplete),capped=cap<jobs.length,complete=!missing&&!capped
  abort()
  return attachInventoryEvidence(jobs.slice(0,cap).map(j=>({...j,sourceListingComplete:complete})),{status:complete?(jobs.length?'complete-inventory':'verified-empty'):'coverage-gap',surface:API,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:false,pagesFetched:2,reportedTotal:rows.length,indiaFacetCount:rows.length,verifiedAt:now,reason:missing?'native-full-description-placeholder-or-missing':capped?'caller-cap':'current-all-public-Jobs-local-pagination-and-stable-full-details'})
 }catch(error){abort();controller.abort(error);options.signal?.throwIfAborted();throw error}finally{clearTimeout(timer)}
}
