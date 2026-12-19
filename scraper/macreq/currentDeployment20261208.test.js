import assert from 'node:assert/strict'
import test,{mock} from 'node:test'
import {run} from './script.js'
import {fixture,currentTransport} from './currentFixture20261208.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
mock.method(globalThis,'fetch',async()=>{throw Error('Uncaptured publisher acquisition forbidden in unit tests')})

test('Macreq derived current transport contains genuine bodies without registered vacancy authority',()=>{
 assert.equal(fixture.validCurrentCheck,false);assert.equal(fixture.registeredCurrentVacancyRun,false)
 assert.equal(fixture.completeCurrentCohortVerified,false);assert.equal(fixture.genuineOriginalBodies,true);assert.equal(fixture.responses.length,2)
})
test('Macreq exact current marketing root and sole programme close with unknown vacancy inventory',async()=>{
 const io=currentTransport(),jobs=await run({fetchImpl:io.fetchImpl}),e=readInventoryEvidence(jobs),a=jobs.nativeCollectionEvidence
 assert.deepEqual(jobs,[]);assert.equal(io.calls.length,4);assert.equal(e.status,'discovery-only');assert.equal(e.listingComplete,false)
 assert.equal(e.reportedTotal,null);assert.equal(e.indiaFacetCount,null);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(a.fullNativeClosingEqual,true);assert.deepEqual(a.originalModels.opening,a.originalModels.closing)
 assert.equal(a.companyGlobalTotal,null);assert.equal(a.companyIndiaTotal,null);assert.equal(a.nativeInventoryQualified,false)
 assert.equal(a.nativeVacancyCount,null);assert.equal(a.observedMarketingRecordCount,1)
})
test('Macreq registered catalog decoration preserves the complete marketing audit and unknown vacancy count',async()=>{
 const io=currentTransport(),scraper=createCatalogScraper(getScraperCatalog().find(row=>row.source==='macreq'))
 const jobs=await scraper.run({fetchImpl:io.fetchImpl}),a=jobs.nativeCollectionEvidence
 assert.ok(a,'The registered output must retain its complete source-owned audit')
 assert.equal(a.publisherRecordKind,'corporate-marketing');assert.equal(a.observedMarketingRecordCount,1);assert.equal(a.nativeVacancyCount,null)
 assert.equal(a.fullNativeClosingEqual,true);assert.deepEqual(a.originalModels.opening,a.originalModels.closing)
 assert.equal(a.sourceScopeComplete,false);assert.equal(a.lifecycleCleanupAllowed,false);assert.equal(io.calls.length,4)
})
test('Macreq unknown complete root fails before any programme or guessed career read',async()=>{
 const io=currentTransport((row,n)=>{if(n===1)row.bodyBase64=Buffer.from('<title>Macreq</title><p>Careers</p>').toString('base64')})
 await assert.rejects(run({fetchImpl:io.fetchImpl}),/unreviewed|profile|qualification/i);assert.equal(io.calls.length,1)
})
test('Macreq complete programme change fails even without any career keyword',async()=>{
 const io=currentTransport((row,n)=>{if(n===2)row.bodyBase64=Buffer.from(Buffer.from(row.bodyBase64,'base64').toString()+'\n// deployment changed').toString('base64')})
 await assert.rejects(run({fetchImpl:io.fetchImpl}),/programme|program|profile/i);assert.equal(io.calls.length,2)
})
test('Macreq original programme MIME remains required',async()=>{
 const io=currentTransport((row,n)=>{if(n===2)row.headers['content-type']='text/html'})
 await assert.rejects(run({fetchImpl:io.fetchImpl}),/MIME/i);assert.equal(io.calls.length,2)
})
for(const ordinal of [3,4])test('Macreq closing original entity '+ordinal+' drift remains held',async()=>{
 const io=currentTransport((row,n)=>{if(n===ordinal)row.bodyBase64=Buffer.from(Buffer.from(row.bodyBase64,'base64').toString()+' changed').toString('base64')})
 await assert.rejects(run({fetchImpl:io.fetchImpl}),/profile|unreviewed|qualification|closing/i);assert.equal(io.calls.length,ordinal)
})
test('Macreq current reviewed root retains exact frozen caller cancellation',async()=>{
 const caller=new AbortController(),reason=Object.freeze({owner:'caller',phase:'current-root'})
 const io=currentTransport((_row,n)=>{if(n===1)caller.abort(reason)})
 await assert.rejects(run({fetchImpl:io.fetchImpl,signal:caller.signal}),error=>error===reason);assert.equal(io.calls.length,1)
})
