import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,isCompleteScraperAttempt,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {FEEDS} from './nativeContract.js'
const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/configured-current-20261206.json.gz',import.meta.url))))
const provider=getScraperCatalog().find(row=>row.source==='crestdatasystems')
async function replay(change=packet=>packet,calls=[]){
 const occurrences=new Map()
 const jobs=await createCatalogScraper(provider).run({now:capture.capturedAt,fetchImpl:async(url,init)=>{
  const occurrence=occurrences.get(url)??0;occurrences.set(url,occurrence+1)
  const original=capture.responses.filter(packet=>packet.requestedUrl===url)[occurrence]
  assert.ok(original,'Only a genuine captured publisher request occurrence is permitted')
  const bytes=Buffer.from(original.bodyBase64,'base64');assert.equal(createHash('sha256').update(bytes).digest('hex'),original.sha256)
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
  calls.push(url)
  const packet=change({...original,headers:{...original.headers},body:bytes.toString()},url)
  return Object.defineProperty(new Response(packet.body,{status:packet.status,headers:packet.headers}),'url',{value:packet.url})
 }})
 return{jobs,calls,assessment:assessSoftFailureAcquisition(provider,jobs)}
}
test('registered current Crest path preserves exact current full inventory and complete runner outcome',async()=>{
 const {jobs,calls,assessment}=await replay()
 assert.equal(calls.length,24);assert.deepEqual(calls,capture.responses.map(packet=>packet.requestedUrl))
 assert.equal(jobs.length,5);assert.ok(jobs.every(job=>job.sourceDetailComplete&&job.sourceScopeComplete&&job.sourceNativeCountry===null&&job.sourceCountryInferred))
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory');assert.equal(readInventoryEvidence(jobs).reportedTotal,8);assert.equal(readInventoryEvidence(jobs).indiaFacetCount,5)
 assert.equal(jobs.nativeCollectionEvidence.closingAuthorityReconciled,true);assert.equal(jobs.nativeCollectionEvidence.closingInventoryAfterDetails,true)
 assert.equal(isCompleteScraperAttempt(assessment.runnerOutcome),true);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(assessment.filterCounts.emptyDescription,0)
})
test('registered authoritative foreign-only census preserves verified India zero rather than unverified zero',async()=>{
 const {jobs,assessment}=await replay((packet,url)=>{
  if(url===FEEDS[0]){const rows=JSON.parse(packet.body).filter(row=>row.job_location.includes(15));packet.body=JSON.stringify(rows);packet.headers['x-wp-total']=String(rows.length)}
  return packet
 })
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs).reportedTotal,3);assert.equal(readInventoryEvidence(jobs).indiaFacetCount,0)
 assert.equal(isCompleteScraperAttempt(assessment.runnerOutcome),true);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.notEqual(assessment.zeroJobEvidence,'unverified-zero');assert.equal(assessment.inventoryEvidence.listingComplete,true)
})
test('registered path preserves the actual Remote-only country hold',async()=>{
 const {jobs,assessment}=await replay((packet,url)=>{
  if(url===FEEDS[0]){const rows=JSON.parse(packet.body);rows.find(row=>row.id===43841).job_location=[140];packet.body=JSON.stringify(rows)}
  if(url===FEEDS[1]){const rows=JSON.parse(packet.body);rows.push({id:140,name:'Remote',slug:'remote'});packet.body=JSON.stringify(rows);packet.headers['x-wp-total']=String(rows.length)}
  return packet
 })
 assert.equal(jobs.length,4);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(isCompleteScraperAttempt(assessment.runnerOutcome),false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('registered path stops on an actual denial without discovery or fallback requests',async()=>{
 const calls=[]
 await assert.rejects(replay((packet,url)=>url===FEEDS[0]?{...packet,status:403}:packet,calls),error=>error.failureKind==='blocked_or_access_denied'&&error.httpStatus===403&&error.abortRetries===true)
 assert.equal(calls.length,6)
})
