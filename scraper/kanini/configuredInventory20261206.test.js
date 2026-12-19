import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,isCompleteScraperAttempt,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {cards,detail} from './currentModels20261117.js'
const capture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/configured-current-20261206.json.gz',import.meta.url))))
// Reuse the recorded census for a simulated final read; the fresh end-to-end
// capture separately verifies the revised request order against the publisher.
const replayResponses=[...capture.responses,...capture.responses.slice(0,7)]
const profile=JSON.parse(readFileSync(new URL('./currentProfile20261117.json',import.meta.url),'utf8'))
const provider=getScraperCatalog().find(entry=>entry.source==='kanini')
const unknownIds=['2887000032884060','2887000032461069','2887000032446938','2887000028170213','2887000033176424','2887000033154002','2887000032495262','2887000028214072']
async function replay(edit=packet=>packet,calls=[]){
 const jobs=await createCatalogScraper(provider).run({requestIntervalMs:0,fetchImpl:async(url,init)=>{
  const packet=replayResponses[calls.length];assert.ok(packet,'Only recorded current bodies and simulated final census')
  assert.equal(url,packet.requestedUrl);assert.equal(init.method,packet.method);assert.equal(init.body??null,packet.requestBody)
  assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  assert.equal(createHash('sha256').update(packet.body).digest('hex'),packet.sha256)
  assert.equal(Buffer.byteLength(packet.body),packet.bytes)
  calls.push({url,method:init.method,body:init.body??null});const row=edit({...packet},calls.length)
  return Object.defineProperty(new Response(row.body,{status:row.status,headers:row.headers}),'url',{value:row.url})
 }})
 return{jobs,calls}
}
test('current registered Kanini returns eleven qualified full descriptions while the exact country gap keeps inventory partial',async()=>{
 const {jobs,calls}=await replay(),audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs),assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(calls.length,49);assert.equal(jobs.length,11);assert.equal(audit.observedListingCount,25)
 assert.equal(audit.nativeCountryUnknownRows,8);assert.equal(audit.nativeExplicitForeignRows,6)
 assert.deepEqual(audit.failures.map(row=>row.id),unknownIds)
 assert.equal(inventory.reason,'current-native-query-enumerated;native-country-unknown')
 assert.equal(inventory.listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
 assert.equal(audit.listingPaginationComplete,true);assert.equal(audit.closingFullNativeInventoryMatch,true)
 assert.equal(assessment.eligibleJobs,11);assert.equal(isCompleteScraperAttempt(assessment.runnerOutcome),false)
 assert.ok(jobs.every(job=>job.applicationVisited===false&&job.applicationValidationQualified===false))
})
test('registered Kanini marks its reconciled full India descriptions separately from incomplete inventory',async()=>{
 const {jobs}=await replay()
 assert.ok(jobs.every(job=>job.nativeDetailModel.criteriaQualified&&job.sourceDetailComplete===true&&job.sourceDetailStatus==='complete'&&job.nativeRoleClosingReconciled===true))
 assert.ok(jobs.every(job=>job.sourceNativeCountry==='India'&&job.country==='India'))
 assert.ok(jobs.every(job=>job.sourceListingComplete===false&&job.sourceScopeComplete===false))
})
test('all eight current held own pages keep absent native country and two empty descriptions without inventing an India job',()=>{
 const rows=capture.responses.slice(3,7).flatMap(packet=>cards(packet.body)),unknown=rows.filter(row=>!row.country)
 assert.deepEqual(unknown.map(row=>row.id),unknownIds);assert.equal(capture.heldDetailResponses.length,8)
 for(const row of unknown){
  assert.equal(row.location,'|');assert.equal(row.country,'')
  const receipt=capture.heldDetailResponses.find(packet=>packet.requestedUrl===row.url),check=capture.heldDetailChecks.find(item=>item.id===row.id)
  assert.ok(receipt);assert.equal(receipt.status,200);assert.equal(createHash('sha256').update(receipt.body).digest('hex'),receipt.sha256)
  assert.equal(check.nativeListingCountry,'');assert.deepEqual(check.metadata,[])
  if(['2887000032461069','2887000032446938'].includes(row.id)){
   assert.deepEqual(check.criteriaText,['Job Description']);assert.throws(()=>detail(receipt.body,row,profile),/full substantive native description/)
  }else assert.doesNotMatch(check.criteriaText.join(' '),/\bIndia\b/i)
 }
 const palantir=capture.heldDetailChecks.find(row=>row.id==='2887000028170213')
 assert.match(palantir.criteriaText.join(' '),/Location\s*:\s*Nashville, TN \(Remote\)/)
})
for(const status of [403,429])test('registered Kanini stops at an HTTP '+status+' receipt without retrying its origin',async()=>{
 const calls=[]
 await assert.rejects(replay((row,index)=>index===8?{...row,status}:row,calls),error=>{
  assert.equal(error.failureKind,'blocked_or_access_denied');assert.equal(error.abortRetries,true);assert.equal(error.httpStatus,status);return true
 })
 assert.equal(calls.length,8)
})
