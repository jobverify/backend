import assert from 'node:assert/strict'
import test from 'node:test'
import {run} from './script.js'
import {fixture,currentTransport} from './currentFixture20261208.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

test('Indi IT derived current root transport does not claim a registered current vacancy run',()=>{
 assert.equal(fixture.validCurrentCheck,false);assert.equal(fixture.registeredCurrentVacancyRun,false)
 assert.equal(fixture.completeCurrentCohortVerified,false);assert.equal(fixture.genuineOriginalBodies,true);assert.equal(fixture.responses.length,8)
})
test('Indi IT exact root200 and seven programmes resolve against actual current root and close in16 reads',async()=>{
 const io=currentTransport(),jobs=await run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),e=readInventoryEvidence(jobs),a=jobs.nativeCollectionEvidence
 assert.deepEqual(jobs,[]);assert.equal(io.calls.length,16);assert.equal(e.status,'discovery-only');assert.equal(e.listingComplete,false)
 assert.equal(e.reportedTotal,null);assert.equal(e.indiaFacetCount,null);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(a.fullNativeClosingEqual,true);assert.deepEqual(a.originalModels.opening,a.originalModels.closing)
 assert.deepEqual(a.nativeFooterCareerPreference,{label:'Careers',href:null});assert.equal(a.companyGlobalTotal,null);assert.equal(a.companyIndiaTotal,null)
 assert.equal(a.originalModels.opening[0].status,200);assert.equal(a.originalModels.opening[0].url,'https://indiit.com/')
 assert.equal(io.calls.filter(url=>url.includes('/ai-development-app/')).length,0)
})
test('Indi IT an unknown root200 body cannot replace the exact historical302 or current cohort',async()=>{
 const io=currentTransport((row,n)=>{if(n===1)row.bodyBase64=Buffer.from('<title>Indi IT Solutions</title>').toString('base64')})
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/302|root|profile/i);assert.equal(io.calls.length,1)
})
test('Indi IT complete changed footer with the same Careers null label remains held',async()=>{
 const io=currentTransport((row,n)=>{if(n===4)row.bodyBase64=Buffer.from(Buffer.from(row.bodyBase64,'base64').toString()+'\n// changed').toString('base64')})
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/programme|profile/i);assert.equal(io.calls.length,4)
})
test('Indi IT current programme original MIME and URL cannot be replaced',async()=>{
 for(const kind of ['mime','url']){
  const io=currentTransport((row,n)=>{if(n===2){if(kind==='mime')row.headers['content-type']='text/html';else row.url='https://indiit.com/other.js'}})
  await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/MIME|URL|redirect|current|profile/i);assert.equal(io.calls.length,2)
 }
})
test('Indi IT a fully supported old302 closing cohort cannot close a current200 opening cohort',async()=>{
 const io=currentTransport(undefined,{historicalClosing:true})
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/closing/i);assert.equal(io.calls.length,17)
})
test('Indi IT complete current closing last programme drift remains held',async()=>{
 const io=currentTransport((row,n)=>{if(n===16)row.bodyBase64=Buffer.from(Buffer.from(row.bodyBase64,'base64').toString()+' changed').toString('base64')})
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/programme|profile|closing/i);assert.equal(io.calls.length,16)
})
test('Indi IT current root retains exact frozen opaque caller cancellation',async()=>{
 const caller=new AbortController(),reason=Object.freeze({owner:'caller',phase:'current-root'})
 const io=currentTransport((_row,n)=>{if(n===1)caller.abort(reason)})
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0,signal:caller.signal}),error=>error===reason);assert.equal(io.calls.length,1)
})
