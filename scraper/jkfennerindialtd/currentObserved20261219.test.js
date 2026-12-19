import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-discovery-20261219.json.gz',import.meta.url))))
function replay(change){const calls=[];return{calls,fetchImpl:async(url,init)=>{calls.push({url,method:init.method});const p=fixture.packets.find(p=>p.url===url&&p.request.method===init.method);assert.ok(p,'Only genuine current declarations');if(init.method==='POST')assert.deepEqual(JSON.parse(init.body),JSON.parse(p.request.body));assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');const body=Buffer.from(p.bodyBase64,'base64').toString(),text=change?.(url,body,calls.length)??body;return Object.defineProperty(new Response(text,{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})}}}
test('current publisher drift retains both native models as held observations without asserting empty India',async()=>{
 const io=replay(),jobs=await run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),a=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,0);assert.equal(a.observedVacancyCount,2);assert.equal(a.heldRecords.length,2);assert.equal(a.companyGlobalTotal,null);assert.equal(a.companyIndiaTotal,null)
 assert.equal(a.corporateProgrammeQualified,false);assert.equal(a.wholeBrowserProgrammeQualified,false);assert.equal(a.fullCriteriaQualified,false);assert.equal(a.sourceScopeComplete,false)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(io.calls.length,26);assert.equal(io.calls.filter(c=>c.method==='POST').length,2)
 for(const r of a.heldRecords){assert.equal(r.country,null);assert.equal(r.criteriaComplete,false);assert.ok(r.nativeOpeningEnvelope.data.positionDetails);assert.ok(r.nativeClosingEnvelope.data.positionDetails)}
})
test('new public path rejects changed native programme before any listing or role requests',async()=>{
 const io=replay((url,body)=>url.endsWith('9513-6cdc6d341a9901e7.js')?body+'\n/* unreviewed */':body)
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/programme changed/)
 assert.equal(io.calls.some(c=>c.method==='POST'),false)
})
test('new public path rejects a foreign tenant carrier before native API requests',async()=>{
 const io=replay((url,body)=>url==='https://jkfenner.com/about-us/careers'?body.replaceAll('d810dada-6d41-4a51-8243-c748e3835713','e810dada-6d41-4a51-8243-c748e3835713'):body)
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/handoff/)
 assert.equal(io.calls.length,2)
})
