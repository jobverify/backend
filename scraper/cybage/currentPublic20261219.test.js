import test from'node:test'
import assert from'node:assert/strict'
import fs from'node:fs'
import{gunzipSync}from'node:zlib'
import{getScraperCatalog,createCatalogScraper}from'../../scraper-support/providers/index.js'
import{readInventoryEvidence,sourceLifecycleCleanupForbidden}from'../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261219/current-public.json.gz',import.meta.url)))),entry='https://www.cybage.com/careers/open-positions',first=entry+'/media-adtech-solution-architect'
async function replay(t,edit=(_url,body)=>body,status=200){
 const reads=[],counts=new Map(),fetchImpl=async(input,init={})=>{
  const url=String(input),n=(counts.get(url)||0)+1;counts.set(url,n);reads.push(url)
  const packet=fixture.packets.find(p=>p.url===url);assert.ok(packet,'No uncaptured endpoint '+url)
  assert.equal(init.method||'GET','GET')
  return Object.defineProperties(new Response(edit(url,Buffer.from(packet.bodyBase64,'base64').toString(),n),{status:url===first?status:packet.status,headers:packet.headers}),{url:{value:packet.responseURL},redirected:{value:false}})
 }
 t.mock.method(globalThis,'fetch',fetchImpl)
 return{reads,run:options=>createCatalogScraper(getScraperCatalog().find(p=>p.source==='cybage')).run({fetchImpl,...options})}
}
test('Cybage registered current cards retain all authored criteria and source-native path identities',async t=>{
 const io=await replay(t),jobs=await io.run()
 assert.equal(jobs.length,8);assert.equal(io.reads.length,18)
 const job=jobs.find(j=>j.jobId==='media-adtech-solution-architect')
 assert.ok(job);assert.ok(job.jobDescription.includes('Educational Requirements'));assert.ok(job.jobDescription.includes('Coach, mentor, and lead internal and external technical project resources.'))
 assert.ok(job.jobDescription.includes('Minimum of 10 years of IT experience inclusive of:'))
 assert.equal(job.country,'India');assert.equal(job.sourceCountryEvidence.countryInferredFromCity,true)
 assert.ok(jobs.every(j=>j.sourceDetailComplete&&j.nativeRoleClosingReconciled&&j.postingDate===null))
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
for(const [name,edit]of[
 ['foreign origin',(url,body)=>url===entry?body.replace('href="/careers/open-positions/media-adtech-solution-architect"','href="https://other.example/careers/open-positions/media-adtech-solution-architect"'):body],
 ['encoded separator',(url,body)=>url===entry?body.replace('/open-positions/media-adtech-solution-architect"','/open-positions/media%2fadtech-solution-architect"'):body],
 ['normalized traversal',(url,body)=>url===entry?body.replace('/open-positions/media-adtech-solution-architect"','/open-positions/../open-positions/media-adtech-solution-architect"'):body],
 ['detail identity mismatch',(url,body)=>url===first?body.replaceAll('Media &amp; AdTech Solution Architect','Different role'):body],
 ['foreign application',(url,body)=>url===first?body.replaceAll('https://careers.cybage.com/PublicPages/UserLogin.aspx','https://other.example/apply'):body],
 ['closing criteria change',(url,body,n)=>url===first&&n===2?body.replace('Coach, mentor, and lead','Unreviewed changed criteria lead'):body],
 ['closing card removal',(url,body,n)=>url===entry&&n===2?body.replaceAll('media-adtech-solution-architect','removed-role'):body],
])test('Cybage current source rejects '+name,async t=>{const io=await replay(t,edit);await assert.rejects(io.run())})
for(const marker of ['This job is closed and no longer accepting applications.','Country: Singapore'])test('Cybage holds authored contradiction '+marker,async t=>{
 const io=await replay(t,(url,body)=>url===first?body.replace('<p>The Solution Architect plays','<p>'+marker+' The Solution Architect plays'):body)
 const jobs=await io.run();assert.equal(jobs.length,7);assert.equal(jobs.some(j=>j.jobId==='media-adtech-solution-architect'),false)
 assert.ok(jobs.nativeCollectionEvidence.failures.some(f=>f.id==='media-adtech-solution-architect'&&f.nativeRecord.description.includes(marker)))
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
for(const status of[401,403,429])test('Cybage stops denied detail HTTP '+status,async t=>{
 const io=await replay(t,undefined,status);await assert.rejects(io.run(),error=>error.status===status&&error.abortRetries===true)
 assert.equal(io.reads.filter(url=>url===first).length,1)
})
test('Cybage current caller result cap preserves all closing evidence',async t=>{
 const io=await replay(t),jobs=await io.run({maxJobs:1});assert.equal(jobs.length,1);assert.equal(io.reads.length,18);assert.equal(jobs.nativeCollectionEvidence.observedListingCount,8)
})
test('Cybage opaque cancellation during audit remains exact',async t=>{
 const io=await replay(t),controller=new AbortController(),reason=Object.freeze({caller:'cybage-audit'})
 await assert.rejects(io.run({signal:controller.signal,onAudit:async()=>{await Promise.resolve();controller.abort(reason)}}),error=>error===reason)
})
