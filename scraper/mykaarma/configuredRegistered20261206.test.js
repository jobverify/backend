import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,isCompleteScraperAttempt,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const capture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/configured-current-20261206.json.gz',import.meta.url))))
const provider=getScraperCatalog().find(p=>p.source==='mykaarma')
async function replay(mutate=row=>row,calls=[]){
 const jobs=await createCatalogScraper(provider).run({fetchImpl:async(url,init)=>{
  const row=capture.responses[calls.length];assert.ok(row,'Only genuine captured reads');assert.equal(row.requestedUrl,url)
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  assert.equal(createHash('sha256').update(row.body).digest('hex'),row.sha256);assert.equal(Buffer.byteLength(row.body),row.bytes)
  calls.push(url);const packet=mutate({...row},calls.length)
  return Object.defineProperty(new Response(packet.body,{status:packet.status,headers:packet.headers}),'url',{value:packet.url})
 }})
 return{jobs,calls}
}
test('registered MyKaarma path preserves the complete current 18-job census and all 9 India descriptions',async()=>{
 const{jobs,calls}=await replay(),audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs),assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(calls.length,40);assert.equal(jobs.length,9);assert.equal(inventory.reportedTotal,18);assert.equal(inventory.indiaFacetCount,9)
 assert.equal(audit.configuredPublicLocationRowCount,24);assert.equal(audit.configuredPublicRecordCount,18)
 assert.equal(audit.observations.length,18);assert.ok(audit.observations.every(o=>o.qualificationIssues.length===0))
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
 assert.ok(jobs.every(j=>j.country==='India'&&j.sourceDetailComplete&&j.nativeRoleClosingReconciled&&j.nativeApplicationRecord.jobPost.uuid===j.jobId))
 assert.ok(jobs.some(j=>j.jobId==='89f22afd-ec26-48b8-90d9-36f9f3f44d54'&&j.nativeJobPost.name===' Data Analyst   '))
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false);assert.equal(isCompleteScraperAttempt(assessment.runnerOutcome),true)
 assert.equal(assessment.eligibleJobs,6);assert.equal(assessment.filterCounts.excludedTitle,3)
 assert.equal(provider.verifiedOn,'2026-12-06');assert.equal(provider.verifiedJobCount,9)
 assert.ok(jobs.every(j=>j.sourcePostingDateUnknown&&j.nativePublicationDate===null&&j.applicationSubmitted===false))
 assert.deepEqual(calls.slice(-3),['https://mykaarma.com/careers/','https://ats.rippling.com/embed/mykaarma/jobs?s=https%3A%2F%2Fmykaarma.com%2Fcareers%2F','https://ats.rippling.com/embed/mykaarma/jobs?s=https%3A%2F%2Fmykaarma.com%2Fcareers%2F&page=1'])
})
for(const status of [403,429])test('registered MyKaarma stops immediately on HTTP '+status+' without publishing staged jobs',async()=>{
 const calls=[]
 await assert.rejects(replay((row,index)=>index===28?{...row,status}:row,calls),error=>{
  assert.equal(error.failureKind,'blocked_or_access_denied');assert.equal(error.abortRetries,true);assert.match(error.message,new RegExp('HTTP '+status));return true
 })
 assert.equal(calls.length,28)
})
