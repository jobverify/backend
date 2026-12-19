import assert from'node:assert/strict'
import test from'node:test'
import{readFileSync}from'node:fs'
import{gunzipSync}from'node:zlib'
import{createHash}from'node:crypto'
import{getScraperCatalog,createCatalogScraper}from'../../scraper-support/providers/index.js'
import{readInventoryEvidence,sourceLifecycleCleanupForbidden,isCompleteScraperAttempt}from'../../scraper-support/utils/inventoryEvidence.js'
import{assessSoftFailureAcquisition}from'../../scripts/softFailureAssessment20261113.mjs'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/configured-current-20261219.json.gz',import.meta.url)))),provider=getScraperCatalog().find(p=>p.source==='kanini')
test('KANINI complete current registered capture reconciles 26 cards and retains eight country holds',async()=>{
 let count=0
 const jobs=await createCatalogScraper(provider).run({requestIntervalMs:0,fetchImpl:async(url,init)=>{
  const p=fixture.packets[count++];assert.ok(p,'No uncaptured endpoint');assert.equal(url,p.url);assert.equal(init.method,p.method);assert.equal(init.body??null,p.requestBody)
  const bytes=Buffer.from(p.bodyBase64,'base64');assert.equal(createHash('sha256').update(bytes).digest('hex'),p.sha256)
  return Object.defineProperty(new Response(bytes,{status:p.status,headers:p.headers}),'url',{value:p.responseURL??p.url})
 }})
 assert.equal(count,fixture.packets.length);assert.equal(count,49);assert.equal(jobs.length,11)
 const audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs),assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(audit.observedListingCount,26);assert.equal(audit.nativeCountryUnknownRows,8);assert.equal(audit.nativeExplicitForeignRows,7)
 assert.equal(audit.listingPaginationComplete,true);assert.equal(audit.closingFullNativeInventoryMatch,true)
 assert.equal(audit.failures.length,8);assert.ok(audit.failures.every(f=>f.reason==='native-country-unknown'))
 assert.equal(inventory.listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.equal(isCompleteScraperAttempt(assessment.runnerOutcome),false)
 assert.equal(assessment.eligibleJobs,11);assert.ok(jobs.every(j=>j.country==='India'&&j.sourceDetailComplete&&j.nativeRoleClosingReconciled&&j.applicationValidationQualified===false))
})
