import test from 'node:test'
import assert from 'node:assert/strict'
globalThis.fetch=async()=>{throw Error('Offline current scope test forbids real network')}
const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
const {readInventoryEvidence}=await import('../../scraper-support/utils/inventoryEvidence.js')
const {assessSoftFailureAcquisition}=await import('../../scripts/softFailureAssessment20261113.mjs')
test('default unreviewed200 is transport-only held evidence and cannot authorize old guessed routes or inventory',async t=>{
 let calls=0;const caller=new AbortController(),stop=Object.freeze({reason:'undeclared second request'})
 t.mock.method(globalThis,'fetch',async(url)=>{calls++;if(calls>1){caller.abort(stop);throw stop}const response=new Response('<html><title>SYNTHETIC unreviewed document</title><body>No qualified current employer or recruitment contract.</body></html>',{status:200,headers:{'content-type':'text/html'}});Object.defineProperty(response,'url',{value:String(url)});Object.defineProperty(response,'redirected',{value:false});return response})
 const provider=getScraperCatalog().find(p=>p.source==='aandbglobal'),result=await createCatalogScraper(provider).run({signal:caller.signal}).then(value=>({value}),error=>({error}))
 assert.equal(result.error,undefined,'Current unknown publisher should remain an explicit transport-only scope hold');assert.equal(calls,1);const jobs=result.value;assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.transportEvidenceOnly,true);assert.equal(jobs.nativeCollectionEvidence.sourceIdentityQualified,false);assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal,null);assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false)
 const inventory=readInventoryEvidence(jobs);assert.equal(inventory.status,'coverage-gap');assert.equal(inventory.listingComplete,false);assert.equal(inventory.reportedTotal,null);assert.equal(inventory.lifecycleCleanupAllowed,false)
 const assessment=assessSoftFailureAcquisition(provider,jobs);assert.equal(assessment.runnerOutcome.success,false);assert.equal(assessment.runnerOutcome.failureKind,'coverage_gap');assert.equal(assessment.cleanupOptions.replaceExisting,false)
})
