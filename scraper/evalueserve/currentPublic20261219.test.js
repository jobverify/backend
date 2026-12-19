import test from'node:test'
import assert from'node:assert/strict'
import fs from'node:fs'
import{gunzipSync}from'node:zlib'
import{getScraperCatalog,createCatalogScraper}from'../../scraper-support/providers/index.js'
import{readInventoryEvidence,sourceLifecycleCleanupForbidden}from'../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261219/current-public.json.gz',import.meta.url)))),entry='https://www.evalueserve.com/careers/',listing='https://www.evalueserve.com/jobs/',native='https://lighthouse.darwinbox.com/ms/candidatev2/main/careers/jobDetails/a6b082a4f6d6e7'
async function replay(t,edit=(_url,body)=>body,status=200){
 const reads=[],counts=new Map(),fetchImpl=async(input,init={})=>{
  const url=String(input),n=(counts.get(url)||0)+1;counts.set(url,n);reads.push(url);const p=fixture.packets.find(p=>p.url===url);assert.ok(p,'No uncaptured endpoint '+url);assert.equal(init.method||'GET','GET')
  return Object.defineProperties(new Response(edit(url,Buffer.from(p.bodyBase64,'base64').toString(),n),{status:url===native?status:p.status,headers:p.headers}),{url:{value:p.responseURL},redirected:{value:false}})
 };t.mock.method(globalThis,'fetch',fetchImpl)
 return{reads,run:options=>createCatalogScraper(getScraperCatalog().find(p=>p.source==='evalueserve')).run({fetchImpl,...options})}
}
test('Evalueserve current declared v2 links retain all observations and hold summary-only criteria',async t=>{
 const io=await replay(t),jobs=await io.run(),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,0);assert.equal(io.reads.length,5)
 assert.equal(audit.observedListingCount,60);assert.equal(audit.observedIndiaListingCount,22)
 assert.equal(audit.nativeOpeningRecords.length,60);assert.equal(audit.nativeClosingRecords.length,60)
 const row=audit.nativeOpeningRecords.find(r=>r.id==='a6b082a4f6d6e7')
 assert.equal(row.country,'India');assert.equal(row.url,native);assert.equal(row.sourceDetailComplete,false)
 assert.ok(audit.failures.some(f=>f.id===row.id&&f.reason==='native-unfurl-without-full-criteria-or-client'))
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null)
})
for(const[name,edit]of[
 ['foreign native origin',(url,body)=>url===listing?body.replace(native,'https://other.example/ms/candidatev2/main/careers/jobDetails/a6b082a4f6d6e7'):body],
 ['encoded native separator',(url,body)=>url===listing?body.replace(native,native.replace('/jobDetails/','/jobDetails%2f')):body],
 ['native traversal',(url,body)=>url===listing?body.replace(native,native.replace('/jobDetails/','/careers/../jobDetails/')):body],
 ['duplicate native ID',(url,body)=>url===listing?body.replace('/jobDetails/a6b082a4f6d6e7','/jobDetails/a6b1ac7c4a0bc7'):body],
 ['country-class contradiction',(url,body)=>url===listing?body.replace('Gurgaon, Haryana, India','Gurgaon, Haryana, Singapore'):body],
 ['closing membership change',(url,body,n)=>url===listing&&n===2?body.replaceAll('Consultant- Fullstack Developer','Different native role'):body],
 ['closing corporate handoff removal',(url,body,n)=>url===entry&&n===2?body.replaceAll('href="/jobs/"','href="/other/"'):body],
])test('Evalueserve current native listing rejects '+name,async t=>{const io=await replay(t,edit);await assert.rejects(io.run())})
for(const status of[401,403,429])test('Evalueserve stops denied native detail HTTP '+status,async t=>{
 const io=await replay(t,undefined,status);await assert.rejects(io.run(),e=>e.status===status&&e.abortRetries===true)
 assert.equal(io.reads.filter(u=>u.startsWith('https://lighthouse.darwinbox.com/')).length,1)
})
test('Evalueserve caller budget prevents unreconciled observation success',async t=>{
 const io=await replay(t);await assert.rejects(io.run({maxRequests:3}),/request budget/i);assert.equal(io.reads.length,3)
})
test('Evalueserve async audit cancellation preserves the exact opaque reason',async t=>{
 const io=await replay(t),controller=new AbortController(),reason=Object.freeze({caller:'evalueserve-audit'})
 await assert.rejects(io.run({signal:controller.signal,onAudit:async()=>{await Promise.resolve();controller.abort(reason)}}),e=>e===reason)
})
