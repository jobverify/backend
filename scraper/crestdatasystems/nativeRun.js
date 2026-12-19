import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {requireNativeHttpResponse} from '../../scraper-support/shared/nativeHttpResponse.js'
import {BASE,CAREERS,BOARD,REBRAND,CONTACT,FEEDS,check,verifyBinding,parseFeed,parseJobs} from './nativeContract.js'
const client=JSON.parse(fs.readFileSync(new URL('./nativeClient.json',import.meta.url)))
export async function runNative(options={}){
 const now=new Date(options.now??Date.now()).toISOString(),timeout=options.timeoutMs??90000
 check(options.maxJobs==null,'Partial cap is unsupported');check(Number.isSafeInteger(timeout)&&timeout>0&&timeout<=180000,'Invalid deadline')
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(Error('Crest deadline exceeded')),timeout)
 const signal=options.signal?AbortSignal.any([options.signal,controller.signal]):controller.signal
 const receipts=[];let totalBytes=0
 async function request(url){
  signal.throwIfAborted();let abort
  try{return await Promise.race([new Promise((_,reject)=>{abort=()=>reject(signal.reason);signal.addEventListener('abort',abort,{once:true})}),(async()=>{
   const r=await(options.fetchImpl??options.fetch??fetch)(url,{method:'GET',headers:{Accept:'text/html,application/json'},redirect:'manual',credentials:'omit',signal})
   await requireNativeHttpResponse(r,url,{context:'Crest native read',signal,callerSignal:options.signal??null})
   signal.throwIfAborted()
   const body=await r.text();signal.throwIfAborted();const bytes=Buffer.byteLength(body);totalBytes+=bytes
   check(bytes<=3000000&&totalBytes<=32000000,'Native response byte budget exceeded')
   receipts.push({url,method:'GET',status:r.status,bytes,sha256:createHash('sha256').update(body).digest('hex'),observedAt:new Date().toISOString()})
   return{body,headers:r.headers}
  })()])}finally{signal.removeEventListener('abort',abort)}
 }
 try{
  const pages=[];for(const url of[BASE,CAREERS,BOARD,REBRAND,CONTACT])pages.push((await request(url)).body)
  const binding=verifyBinding(pages,client)
  const feeds=[];for(const url of FEEDS)feeds.push(await request(url))
  const [rows,locations,teams]=feeds.map(parseFeed),details=[]
  check(rows.every(r=>typeof r.link==='string'&&/^https:\/\/www\.crestdata\.ai\/jobs\/[a-z0-9-]+\/$/.test(r.link)),'Invalid role URL')
  for(const row of rows)details.push((await request(row.link)).body)
  const observed=parseJobs(rows,locations,teams,details,now,binding)
  const closingPages=[];for(const url of[BASE,CAREERS,BOARD,REBRAND,CONTACT])closingPages.push((await request(url)).body)
  const closingBinding=verifyBinding(closingPages,client)
  check(isDeepStrictEqual(binding,closingBinding),'Closing employer/navigation/office authority drift')
  for(let i=0;i<FEEDS.length;i++){
   const final=await request(FEEDS[i]);parseFeed(final)
   check(final.body===feeds[i].body&&final.headers.get('x-wp-total')===feeds[i].headers.get('x-wp-total')&&final.headers.get('x-wp-totalpages')===feeds[i].headers.get('x-wp-totalpages'),'Final native inventory/taxonomy drift')
  }
  signal.throwIfAborted()
  const failures=observed.flatMap(job=>[...(!job.country?[{id:job.jobId,reason:'native-country-unqualified'}]:[]),...(!job.sourceDetailComplete?[{id:job.jobId,reason:'native-criteria-missing'}]:[])])
  const complete=failures.length===0,jobs=observed.filter(job=>job.country==='India'&&job.sourceDetailComplete)
  for(const job of observed){
   Object.assign(job,{sourceListingComplete:complete,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete,nativeRoleClosingReconciled:true})
   if(job.sourceCountryProvenance)Object.assign(job.sourceCountryProvenance,{receiptSHA256:createHash('sha256').update(pages[4]).digest('hex'),closingReceiptSHA256:createHash('sha256').update(closingPages[4]).digest('hex')})
  }
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{source:'crestdatasystems',nativeRecords:structuredClone(rows),nativeLocationTaxonomy:structuredClone(locations),nativeTeamTaxonomy:structuredClone(teams),observedRecords:observed,excludedForeignRecords:observed.filter(job=>job.country&&job.country!=='India'),failures,sourceScopeComplete:complete,lifecycleCleanupAllowed:complete,companyGlobalTotal:null,companyIndiaTotal:null,configuredPublicRecordCount:rows.length,closingInventoryAfterDetails:true,closingAuthorityReconciled:true,openingBinding:binding,closingBinding,retainedResponses:receipts},configurable:true})
  return attachInventoryEvidence(jobs,{status:complete?'complete-inventory':'coverage-gap',surface:BOARD,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,pagesFetched:1,reportedTotal:rows.length,indiaFacetCount:observed.every(job=>job.country)?observed.filter(job=>job.country==='India').length:null,verifiedAt:now,reason:complete?'Complete configured native public feed, full role criteria and current employer office provenance; closing authority and final full inventory reconciled':failures.map(failure=>failure.reason).filter((reason,index,all)=>all.indexOf(reason)===index).join(';')})
 }finally{clearTimeout(timer);controller.abort()}
}
