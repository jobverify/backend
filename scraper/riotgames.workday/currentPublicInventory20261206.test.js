import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {verifyCurrentRegisteredCompletion} from './currentCompletionTestSupport.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-public-inventory-20261206.json.gz',import.meta.url))))
const surface='https://www.riotgames.com/en/work-with-us'
const replay=async(transform=(body)=>body)=>{
 const calls=[];let listingRead=0
 const jobs=await run({now:()=>new Date(fixture.observedAt),requestIntervalMs:0,fetchImpl:async url=>{
  calls.push(url)
  const row=url===surface?(++listingRead===1?fixture.opening:fixture.closing):fixture.beforeResponses.find(r=>r.requestedURL===url)
  assert.ok(row,'Only current captured requests are admitted: '+url)
  const response=new Response(url===surface?transform(row.body,listingRead):row.body,{status:row.status,headers:{'content-type':row.contentType||'text/html'}})
  Object.defineProperty(response,'url',{value:row.finalURL});return response
 }})
 return {jobs,calls}
}

test('registered Riot source reconciles all 193 current public roles and reports a complete zero-India partition',async()=>{
 const {jobs,calls}=await replay(),evidence=readInventoryEvidence(jobs)
 assert.equal(jobs.length,0)
 assert.deepEqual(calls,[surface,surface])
 assert.equal(evidence.status,'complete-inventory')
 assert.equal(evidence.reportedTotal,193)
 assert.equal(evidence.indiaFacetCount,0)
 assert.equal(evidence.firstParty,true)
 assert.equal(evidence.listingComplete,true)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 const native=jobs.nativeCollectionEvidence
 assert.equal(native.sourceScopeComplete,true)
 assert.equal(native.nativePublicRecordCount,193)
 assert.equal(native.nonIndiaRecords.length,193)
 assert.ok(native.nonIndiaRecords.every(row=>row.nativeLocations.every(location=>location.nativeCountry&&location.nativeCountry!=='India')))
})

test('complete Riot public inventory survives registered metadata and runner completion classification',async()=>{
 const {jobs}=await replay();verifyCurrentRegisteredCompletion(jobs,'riotgames',fixture.observedAt,193)
})

test('a city without a native country cannot become a foreign or empty India inventory',async()=>{
 await assert.rejects(replay(body=>body.replaceAll('Shanghai, China','Mumbai')),/native country unresolved/)
})

test('a newly declared India primary office cannot be discarded by the zero-India contract',async()=>{
 await assert.rejects(replay(body=>body.replaceAll('Shanghai, China','Mumbai, India')),/India roles require current native detail/)
})

test('an India secondary office cannot be discarded behind an explicit foreign primary office',async()=>{
 await assert.rejects(replay(body=>body.replaceAll('Mercer Island, USA','Mumbai, India')),/India roles require current native detail/)
})

test('missing active native rows cannot be promoted from the embedded model alone',async()=>{
 await assert.rejects(replay(body=>body.replace('class="job-row__inner js-job-url"','class="removed-role"')),/native visible row count mismatch/)
})

test('a changed closing inventory retains a coverage failure even when the role count is stable',async()=>{
 await assert.rejects(replay((body,read)=>read===2?body.replaceAll('Anti-Cheat Engineering','Changed Engineering'):body),/native inventory changed during closing read/)
})

test('the visible public total must agree with the complete native records',async()=>{
 await assert.rejects(replay(body=>body.replace('Open Positions: <strong>193</strong>','Open Positions: <strong>194</strong>')),/native public total mismatch/)
})
