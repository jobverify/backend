import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {isCompleteScraperAttempt} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/configured-current-20261206.json.gz',import.meta.url))))
test('Kumaran registered path preserves the complete current128-response public inventory and full details',async context=>{
 context.mock.timers.enable({apis:['Date'],now:Date.parse(fixture.capturedAt)})
 const visits=new Map(),calls=[],provider=getScraperCatalog().find(p=>p.source==='kumaransystems')
 const jobs=await createCatalogScraper(provider).run({requestIntervalMs:0,fetchImpl:async(url,options)=>{
  const at=visits.get(url)??0;visits.set(url,at+1);calls.push(url)
  const r=fixture.responses.filter(r=>r.requestedUrl===url)[at];assert.ok(r,'No uncaptured read')
  assert.equal(createHash('sha256').update(r.body).digest('hex'),r.sha256)
  assert.equal(options.method,'GET');assert.equal(options.redirect,'manual');assert.equal(options.credentials,'omit')
  return Object.defineProperty(new Response(r.body,{status:r.status,headers:r.headers}),'url',{value:r.url})
 }})
 const assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(calls.length,128);assert.equal(jobs.length,49);assert.ok(jobs.every(j=>j.sourceDetailComplete))
 assert.equal(isCompleteScraperAttempt(assessment.runnerOutcome),true);assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,true)
 assert.equal(jobs.nativeCollectionEvidence.configuredPublicRecordCount,69)
 assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal,null);assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,null)
 assert.equal(assessment.eligibleJobs,23)
})
