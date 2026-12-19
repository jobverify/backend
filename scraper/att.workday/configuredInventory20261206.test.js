import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {INDIA_URL} from './nativeContract.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-inventory-20261206.json.gz',import.meta.url))))
const firstRole=fixture.packets.find(packet=>packet.url.includes('/job/')).url
function replay(edit=(_url,body)=>body){
 const counts=new Map(),calls=[]
 return {calls,options:{fetch:async url=>{
  const index=counts.get(url)||0;counts.set(url,index+1);calls.push(url)
  const packets=fixture.packets.filter(packet=>packet.url===url)
  // Unit-test stable detail rereads use the retained detail document. Fresh
  // independent closing responses are required separately for live recovery.
  const packet=packets[index]||(url.includes('/job/')?packets[0]:null)
  assert.ok(packet,'Only a captured URL may be read '+url)
  return {status:packet.status,url:packet.responseUrl,text:async()=>edit(url,packet.body,index)}
 }}}
}

test('the complete configured AT&T India inventory permits reconciliation without inventing exact expiry dates',async()=>{
 const io=replay(),jobs=await run(io.options),evidence=readInventoryEvidence(jobs)
 assert.equal(jobs.length,21)
 assert.equal(evidence.status,'complete-inventory');assert.equal(evidence.reportedTotal,21);assert.equal(evidence.indiaFacetCount,21)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.ok(jobs.every(job=>job.sourceScopeComplete&&job.sourceListingComplete&&job.sourceDetailComplete))
 assert.ok(jobs.every(job=>job.closingDate===null&&job.sourceClosingDateIsExact===false&&job.nativeValidThrough))
 assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal,null)
 assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,true)
 assert.equal(jobs.nativeCollectionEvidence.closingDetailsMatch,true)
})

test('AT&T rechecks every full detail before the final complete India page sequence',async()=>{
 const io=replay();await run(io.options)
 const details=io.calls.filter(url=>url.includes('/job/'))
 assert.equal(details.length,42)
 for(const url of new Set(details))assert.equal(details.filter(value=>value===url).length,2)
 assert.equal(io.calls.at(-2),INDIA_URL)
 assert.ok(io.calls.at(-1).includes('/search-jobs/results?'))
})

test('AT&T does not qualify a detail whose full criteria change before closing',async()=>{
 const phrase='Review, validate, and maintain application interface inventories'
 const io=replay((url,body,index)=>{
  if(url!==firstRole||index!==1)return body
  assert.ok(body.includes(phrase));return body.replaceAll(phrase,'Review, validate, and revise application interface inventories')
 })
 await assert.rejects(run(io.options),/closing.*detail|detail.*changed/i)
})

test('unavailable AT&T native criteria preserve the coverage gap and forbid cleanup',async()=>{
 const io=replay((url,body)=>url===firstRole?body.replaceAll('ats-description','unpublished-description'):body)
 const jobs=await run(io.options)
 assert.equal(jobs.length,20);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(jobs.nativeCollectionEvidence.failures.length,1)
 assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,false)
})

test('AT&T final country inventory changes cannot authorize cleanup',async()=>{
 const io=replay((url,body,index)=>url===INDIA_URL&&index===1?body.replace('data-total-job-results="21"','data-total-job-results="22"'):body)
 await assert.rejects(run(io.options),/total|drift|count/i)
})

test('AT&T denied closing details preserve the HTTP status and stop immediately',async()=>{
 const io=replay(),fetch=io.options.fetch
 io.options.fetch=async url=>{
  const page=await fetch(url)
  if(url===firstRole&&io.calls.filter(value=>value===url).length===2)return {...page,status:429,text:async()=>'<title>Rate limited</title>'}
  return page
 }
 await assert.rejects(run(io.options),error=>error.status===429&&error.abortRetries===true&&error.failureKind==='blocked_or_access_denied')
 assert.equal(io.calls.at(-1),firstRole)
})

test('a caller cap cannot become a complete truncated AT&T census',async()=>{
 const io=replay()
 await assert.rejects(run({...io.options,maxJobs:1}),/truncate/)
 assert.deepEqual(io.calls,[INDIA_URL])
})
