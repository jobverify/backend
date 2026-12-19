import test from'node:test'
import assert from'node:assert/strict'
import fs from'node:fs'
import{gunzipSync}from'node:zlib'
import{getScraperCatalog,createCatalogScraper}from'../../scraper-support/providers/index.js'
import{sourceLifecycleCleanupForbidden,readInventoryEvidence}from'../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261219/current-public.json.gz',import.meta.url)))),entry='https://appinventiv.com/career/'
async function replay(t,edit=(_url,body)=>body,status=200){
 const reads=[],counts=new Map(),fetchImpl=async(input,init={})=>{
  const url=String(input),n=(counts.get(url)||0)+1;counts.set(url,n);reads.push(url);const p=fixture.packets.find(p=>p.url===url);assert.ok(p,'No uncaptured endpoint '+url)
  assert.equal(init.method||'GET','GET');return Object.defineProperties(new Response(edit(url,Buffer.from(p.bodyBase64,'base64').toString(),n),{status:url.includes('/career-apply.js')?status:p.status,headers:p.headers}),{url:{value:p.responseURL},redirected:{value:false}})
 };t.mock.method(globalThis,'fetch',fetchImpl)
 return{reads,run:options=>createCatalogScraper(getScraperCatalog().find(p=>p.source==='appinventivtechnologies')).run({fetchImpl,...options})}
}
test('AppInventiv current role-bound modals preserve complete nested criteria and native application IDs',async t=>{
 const io=await replay(t),jobs=await io.run();assert.equal(jobs.length,3);assert.equal(io.reads.length,6)
 assert.deepEqual(jobs.map(j=>j.jobId),['238','188','239'])
 assert.ok(jobs.find(j=>j.jobId==='238').jobDescription.includes('Quick learner and strong collaborator'))
 assert.ok(jobs.find(j=>j.jobId==='188').jobDescription.includes('Excellent communication and teamwork skills.'))
 assert.ok(jobs.every(j=>j.sourceDetailComplete&&j.country==='India'&&j.nativeRoleClosingReconciled&&j.postingDate===null))
 assert.equal(jobs.nativeCollectionEvidence.observedListingCount,4);assert.ok(jobs.nativeCollectionEvidence.failures.some(f=>f.id==='218'&&f.reason==='unqualified-workplace-country'))
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
for(const[name,edit]of[
 ['changed complete modal client',(url,body)=>url.includes('/career-apply.js')?body+';unreviewed();':body],
 ['changed legacy client',(url,body)=>url.includes('/career_old.js')?body+';unreviewed();':body],
 ['foreign modal target',(url,body)=>url===entry?body.replace('data-target="#JobModal238"','data-target="https://other.example/#JobModal238"'):body],
 ['duplicate modal identity',(url,body)=>url===entry?body.replace('id="JobModal188"','id="JobModal238"'):body],
 ['title/application identity conflict',(url,body)=>url===entry?body.replaceAll('data-text="Content Writer"','data-text="Foreign title"'):body],
 ['closing full criteria change',(url,body,n)=>url===entry&&n===2?body.replaceAll('Quick learner and strong collaborator','Changed final criteria'):body],
 ['hidden active control',(url,body)=>url===entry?body.replace('class="job-desc-button" data-target="#JobModal238"','class="job-desc-button" hidden data-target="#JobModal238"'):body],
 ['modal with an unreviewed hidden root',(url,body)=>url===entry?body.replace('id="JobModal238" class=','id="JobModal238" hidden class='):body],
 ['changed inherited criteria presentation',(url,body)=>url===entry?body.replace('</head>','<style>.job-desc-prose li { display: none; }</style></head>'):body],
])test('AppInventiv current modal contract rejects '+name,async t=>{const io=await replay(t,edit);await assert.rejects(io.run())})
for(const marker of['This job is closed and no longer accepting applications.','Country: Singapore'])test('AppInventiv holds authored role contradiction '+marker,async t=>{
 const io=await replay(t,(url,body)=>url===entry?body.replace('Translate complex technical concepts','Translate complex technical concepts '+marker):body)
 const jobs=await io.run();assert.equal(jobs.length,2);assert.equal(jobs.some(j=>j.jobId==='238'),false)
 assert.ok(jobs.nativeCollectionEvidence.failures.some(f=>f.id==='238'&&f.nativeRecord.description.includes(marker)))
})
for(const status of[401,403,429])test('AppInventiv stops denied modal-client HTTP '+status,async t=>{
 const io=await replay(t,undefined,status);await assert.rejects(io.run(),e=>e.status===status&&e.abortRetries===true);assert.equal(io.reads.filter(u=>u.includes('/career-apply.js')).length,1)
})
test('AppInventiv result cap preserves all original modality and closing evidence',async t=>{
 const io=await replay(t),jobs=await io.run({maxJobs:1});assert.equal(jobs.length,1);assert.equal(jobs.nativeCollectionEvidence.observedListingCount,4);assert.equal(io.reads.length,6)
})
test('AppInventiv asynchronous audit cancellation retains its exact frozen reason',async t=>{
 const io=await replay(t),controller=new AbortController(),reason=Object.freeze({caller:'appinventiv-audit'})
 await assert.rejects(io.run({signal:controller.signal,onAudit:async()=>{await Promise.resolve();controller.abort(reason)}}),e=>e===reason)
})
