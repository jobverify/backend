import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test from 'node:test'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {isCompleteScraperAttempt,readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'

test('registered Coralogix current receipts preserve the complete public array and all same-ID India criteria',async()=>{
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
  const provider=getScraperCatalog().find(p=>p.source==='coralogix'),jobs=await createCatalogScraper(provider).run(),assessment=assessSoftFailureAcquisition(provider,jobs)
  assert.equal(next,33);assert.equal(jobs.length,12);assert.ok(jobs.every(j=>j.sourceDetailComplete&&j.sourceScopeComplete))
  assert.equal(readInventoryEvidence(jobs).reportedTotal,58);assert.equal(readInventoryEvidence(jobs).indiaFacetCount,12)
  assert.equal(assessment.eligibleJobs,8);assert.equal(assessment.filterCounts.excludedTitle,4)
  assert.equal(isCompleteScraperAttempt(assessment.runnerOutcome),true)
  assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal,null);assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,null)
 }finally{globalThis.fetch=prior}
})
