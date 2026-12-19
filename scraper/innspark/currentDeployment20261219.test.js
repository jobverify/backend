import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test,{mock} from 'node:test'
import {run} from './script.js'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url))))
const old=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/publisher-20261208.json.gz',import.meta.url))))
mock.method(globalThis,'fetch',async()=>{throw Error('Uncaptured Innspark regression network forbidden')})
function transport(change){
 const calls=[]
 return {calls,fetchImpl:async(url,init)=>{
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
  calls.push(url);assert.ok(calls.length<=28)
  const row=structuredClone(fixture.originals[(calls.length-1)%14]);assert.equal(url,row.requestedURL)
  change?.(row,calls.length)
  return Object.defineProperty(new Response(Buffer.from(row.bodyBase64,'base64'),{status:row.status,headers:row.headers}),'url',{value:row.finalURL})
 }}
}
const execute=io=>run({fetchImpl:io.fetchImpl,requestIntervalMs:0})
test('Innspark December19 genuine assembled originals are observations without a current closing claim',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.originals.length,14)
 assert.equal(fixture.assembledFromSeparatePhysicalAcquisitions,true)
 for(const key of ['validCurrentCheck','registeredCurrentVacancyRun','completeCurrentCohortVerified','publisherProgramsExecuted'])assert.equal(fixture[key],false)
})
test('Innspark December19 registered cohort preserves four conflicted CMS records and general intake',async()=>{
 const io=transport(),provider=getScraperCatalog().find(p=>p.source==='innspark')
 const jobs=await createCatalogScraper(provider).run({fetchImpl:io.fetchImpl,requestIntervalMs:0})
 const audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs),observed=readSourceObservationEvidence(jobs,'innspark')
 assert.equal(io.calls.length,28);assert.deepEqual(jobs,[])
 assert.equal(audit.nativeCmsRecords.length,4);assert.equal(audit.intakeForms.length,1)
 assert.deepEqual(audit.originalModels.opening,audit.originalModels.closing)
 assert.equal(audit.nativeCmsRecords.filter(r=>r.nativeLink==='https://www.framer.com/careers/').length,3)
 assert.equal(audit.nativeCmsRecords.filter(r=>r.nativeLink===null).length,1)
 assert.ok(audit.nativeCmsRecords.every(r=>r.nativePublishedLocation.includes('India')&&r.country===null&&r.jobDescription===null&&r.postingDate===null&&!r.sourceEmployerQualified&&!r.sourceDetailComplete))
 assert.equal(new Set(audit.nativeCmsRecords.map(r=>r.nativePublishedDescription)).size,1)
 assert.ok(audit.nativeCmsRecords.every(r=>r.nativeListedOn==='2025-05-01T00:00:00.000Z'))
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.unqualifiedWholeProgrammeDependencyClosure,true)
 assert.equal(inventory.status,'discovery-only');assert.equal(inventory.listingComplete,false);assert.equal(inventory.reportedTotal,null)
 assert.equal(observed.observedRecordCount,5);assert.equal(observed.observedVacancyCount,0);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
for(const target of [3,4,5,6,7,8])test('Innspark December19 unreviewed whole publisher or programme holds at read '+target,async()=>{
 const io=transport((row,n)=>{if(n===target)row.bodyBase64=Buffer.concat([Buffer.from(row.bodyBase64,'base64'),Buffer.from('\n<!-- unreviewed -->')]).toString('base64')})
 await assert.rejects(execute(io),/profile/);assert.equal(io.calls.length,target)
})
test('Innspark December19 same-count criteria mismatch holds at its first native detail',async()=>{
 const io=transport((row,n)=>{if(n===9){const bytes=Buffer.from(row.bodyBase64,'base64'),offset=bytes.indexOf(Buffer.from("We're seeking"));assert.ok(offset>0);bytes[offset]=90;row.bodyBase64=bytes.toString('base64')}})
 await assert.rejects(execute(io),/description/);assert.equal(io.calls.length,11)
})
test('Innspark December19 cannot substitute the previously reviewed deployment during closing',async()=>{
 const io=transport((row,n)=>{if(n===16)row.bodyBase64=old.originals[1].bodyBase64})
 await assert.rejects(execute(io),/profile/);assert.equal(io.calls.length,16)
})
test('Innspark December19 final full body change cannot pass equal count and visible criteria',async()=>{
 const io=transport((row,n)=>{if(n===28)row.bodyBase64=Buffer.concat([Buffer.from(row.bodyBase64,'base64'),Buffer.from(' ')]).toString('base64')})
 await assert.rejects(execute(io),/closing/);assert.equal(io.calls.length,28)
})
