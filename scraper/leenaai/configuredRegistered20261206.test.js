import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test from 'node:test'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {isCompleteScraperAttempt,readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'

test('registered Leena current receipts preserve the complete configured inventory and independent title eligibility',async()=>{
 const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/configured-current-20261206.json.gz',import.meta.url))))
 assert.equal(fixture.synthetic,false)
 const prior=globalThis.fetch;let next=0
 globalThis.fetch=async(url,options)=>{
  const r=fixture.responses[next++];assert.ok(r,'No unrecorded request');assert.equal(String(url),r.requestedUrl)
  assert.equal(options.method,'GET');assert.equal(options.redirect,'manual');assert.equal(options.credentials,'omit')
  assert.equal(r.status,200);assert.equal(createHash('sha256').update(r.body).digest('hex'),r.sha256)
  return Object.defineProperty(new Response(r.body,{status:r.status,headers:r.headers}),'url',{value:r.url})
 }
 try{
  const provider=getScraperCatalog().find(p=>p.source==='leenaai'),jobs=await createCatalogScraper(provider).run(),assessment=assessSoftFailureAcquisition(provider,jobs)
  assert.equal(next,14);assert.equal(jobs.length,3);assert.ok(jobs.every(j=>j.sourceDetailComplete&&j.sourceScopeComplete))
  assert.equal(readInventoryEvidence(jobs).reportedTotal,7);assert.equal(readInventoryEvidence(jobs).indiaFacetCount,3)
  assert.equal(assessment.eligibleJobs,0);assert.equal(assessment.filterCounts.excludedTitle,3)
  assert.equal(isCompleteScraperAttempt(assessment.runnerOutcome),true)
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal,null);assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,null)
 }finally{globalThis.fetch=prior}
})
