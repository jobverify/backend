import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test from 'node:test'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-acquisition-20261219.json.gz',import.meta.url))))
test('Pure genuine current acquisition retains all148 foreign observations without company zero or cleanup',async()=>{
 assert.equal(capture.synthetic,false);assert.equal(capture.packets.length,10)
 const provider=getScraperCatalog().find(p=>p.source==='checkoutcom');let reads=0
 const jobs=await createCatalogScraper(provider).run({now:capture.at,requestIntervalMs:0,fetchImpl:async(url,init)=>{
  const packet=capture.packets[reads++];assert.ok(packet);assert.equal(url,packet.url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const body=Buffer.from(packet.bodyBase64,'base64');assert.equal(body.length,packet.bytes);assert.equal(createHash('sha256').update(body).digest('hex'),packet.sha256)
  return Object.defineProperty(new Response(body,{status:packet.status,headers:packet.headers}),'url',{value:packet.finalUrl})
 }})
 assert.equal(reads,10);assert.equal(jobs.length,0)
 const audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs),assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(audit.observations.length,2);assert.equal(audit.observations[0].rows.length,148);assert.equal(audit.observations[1].rows.length,148)
 assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.lifecycleCleanupAllowed,false)
 assert.equal(audit.nativeProgramsExecuted,false);assert.equal(audit.applicationEndpointFetched,false);assert.equal(audit.applicationsSubmitted,false)
 assert.equal(inventory.listingComplete,true);assert.equal(inventory.reportedTotal,null);assert.equal(inventory.indiaFacetCount,null)
 assert.equal(assessment.runnerOutcome.success,true);assert.equal(assessment.runnerOutcome.rawRecords,148);assert.equal(assessment.runnerOutcome.processingComplete,true)
 assert.deepEqual(assessment.cleanupOptions,{replaceExisting:false})
})
