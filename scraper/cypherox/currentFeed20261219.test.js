import test from'node:test'
import assert from'node:assert/strict'
import fs from'node:fs'
import{gunzipSync}from'node:zlib'
import{getScraperCatalog,createCatalogScraper}from'../../scraper-support/providers/index.js'
import{readInventoryEvidence,sourceLifecycleCleanupForbidden}from'../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261219/current-feed.json.gz',import.meta.url)))),feed='https://cxportal.cypherox.com/api/openings'
async function replay(t,edit=(_url,body)=>body,status=200){
 const reads=[],count=new Map()
 const fetchImpl=async(input,init={})=>{const url=String(input),n=(count.get(url)||0)+1;count.set(url,n);reads.push({url,n});assert.equal(init.method||'GET','GET');const p=fixture.packets.find(p=>p.url===url);assert.ok(p,'No uncaptured endpoint '+url);const body=edit(url,Buffer.from(p.bodyBase64,'base64').toString(),n);return Object.defineProperties(new Response(body,{status:url===feed?status:p.status,headers:p.headers}),{url:{value:p.responseURL},redirected:{value:false}})}
 t.mock.method(globalThis,'fetch',fetchImpl)
 const run=(options={})=>createCatalogScraper(getScraperCatalog().find(p=>p.source==='cypherox')).run({fetchImpl,...options})
 return {run,reads}
}
test('Cypherox registered current employer-declared portal retains native role IDs and full criteria with closing proof',async t=>{
 const io=await replay(t),jobs=await io.run(),rows=JSON.parse(Buffer.from(fixture.packets.find(p=>p.url===feed).bodyBase64,'base64')).openings
 assert.equal(jobs.length,rows.length);assert.ok(jobs.length>0)
 assert.deepEqual(jobs.map(j=>j.jobId),rows.map(r=>String(r.id)))
 assert.ok(jobs.every(j=>j.sourceDetailComplete&&j.sourceScopeComplete===false&&j.nativeRoleClosingReconciled))
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(io.reads.filter(r=>r.url===feed).length,2)
 for(const job of jobs){const row=rows.find(r=>String(r.id)===job.jobId);for(const section of row.sections)for(const item of section.items)assert.ok(job.jobDescription.includes(item))}
})
for(const [name,edit]of[
 ['changed complete careers program',(url,body)=>url.includes('/cx-careers.js')?body+';unreviewed()':body],
 ['changed authored CSS',(url,body)=>url.includes('/styles.lean.css')?body+'body{display:none}':body],
 ['changed whole publisher',(url,body)=>url.endsWith('/career')?body.replace('</body>','<script>unreviewed()</script></body>'):body],
 ['changed closing membership',(url,body,n)=>{if(url!==feed||n!==2)return body;const p=JSON.parse(body);p.openings=p.openings.slice(1);return JSON.stringify(p)}],
 ['unqualified empty native feed',(url,body)=>{if(url!==feed)return body;const p=JSON.parse(body);p.openings=[];return JSON.stringify(p)}],
])test('Cypherox current migration rejects '+name,async t=>{
 const io=await replay(t,edit);await assert.rejects(io.run())
})
test('Cypherox unknown office stays held without inventing a country',async t=>{
 const io=await replay(t,(url,body)=>{if(url!==feed)return body;const p=JSON.parse(body);p.openings[0].office='Unreviewed Office';return JSON.stringify(p)})
 const jobs=await io.run(),audit=jobs.nativeCollectionEvidence
 assert.ok(audit.failures.some(f=>f.reason==='unqualified-office-country'))
 assert.equal(jobs.some(j=>j.sourceNativeListing.office==='Unreviewed Office'),false)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
for(const status of [401,403,429])test('Cypherox native HTTP '+status+' stops after one feed request',async t=>{
 const io=await replay(t,undefined,status)
 await assert.rejects(io.run(),e=>e.status===status&&e.abortRetries===true)
 assert.equal(io.reads.filter(r=>r.url===feed).length,1)
})
test('Cypherox preserves the native response clock without inventing vacancy publication dates',async t=>{
 const io=await replay(t,(url,body,n)=>{if(url!==feed||n!==2)return body;const p=JSON.parse(body);p.updated='2026-12-19T10:00:00+00:00';return JSON.stringify(p)})
 const jobs=await io.run(),audit=jobs.nativeCollectionEvidence
 assert.notEqual(audit.nativeOpeningEnvelope.updated,audit.nativeClosingEnvelope.updated)
 assert.ok(jobs.every(job=>job.postingDate===null))
})
test('Cypherox opaque cancellation during a native response remains authoritative',async t=>{
 const controller=new AbortController(),reason=Object.freeze({cancel:'caller-native-read'})
 const io=await replay(t,(url,body)=>{if(url===feed)controller.abort(reason);return body})
 await assert.rejects(io.run({signal:controller.signal}),error=>error===reason)
 assert.equal(io.reads.filter(r=>r.url===feed).length,1)
})
test('Cypherox opaque pre-cancellation starts no public requests',async t=>{
 const controller=new AbortController();controller.abort(null)
 const io=await replay(t);await assert.rejects(io.run({signal:controller.signal}),error=>error===null)
 assert.equal(io.reads.length,0)
})
test('Cypherox contact-carrier projection cannot hide a new executable declaration',async t=>{
 const io=await replay(t,(url,body)=>url.endsWith('/career')?body.replace('</body>','<script>const x=\'data-cfemail="1234567890abcdef"\';unreviewed();</script></body>'):body)
 await assert.rejects(io.run(),/whole current publisher changed/)
})

for(const [text,reason]of[
 ['This job is closed and no longer accepting applications.','authored-role-closed'],
 ['This position is filled.','authored-role-closed'],
 ['Applications are closed.','authored-role-closed'],
 ['Country: Singapore','authored-country-contradiction'],
 ['Workplace country: Singapore','authored-country-contradiction'],
 ['Job country: Unknown','authored-country-contradiction'],
])test('Cypherox holds authored role qualification: '+text,async t=>{
 const io=await replay(t,(url,body)=>{if(url!==feed)return body;const p=JSON.parse(body);p.openings.find(r=>r.id===1).sections[0].items.push(text);return JSON.stringify(p)})
 const jobs=await io.run(),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,8);assert.equal(jobs.some(j=>j.jobId==='1'),false)
 const held=audit.failures.find(f=>f.id===1)
 assert.equal(held?.reason,reason);assert.ok(held.nativeRecord.sections[0].items.includes(text))
 assert.ok(audit.sourceNativeClosingRaw.find(r=>r.id===1).sections[0].items.includes(text))
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('Cypherox explicit India country remains compatible with its reviewed native office',async t=>{
 const io=await replay(t,(url,body)=>{if(url!==feed)return body;const p=JSON.parse(body);p.openings.find(r=>r.id===1).sections[0].items.push('Country: India');return JSON.stringify(p)})
 const jobs=await io.run(),job=jobs.find(j=>j.jobId==='1')
 assert.equal(jobs.length,9);assert.equal(job.country,'India');assert.ok(job.sourceNativeListing.sections[0].items.includes('Country: India'))
})

test('Cypherox awaits asynchronous audit cancellation and preserves the frozen caller reason',async t=>{
 const controller=new AbortController(),reason=Object.freeze({cancel:'async-audit'})
 const io=await replay(t)
 await assert.rejects(io.run({signal:controller.signal,onAudit:async()=>{await Promise.resolve();controller.abort(reason)}}),error=>error===reason)
})

test('Cypherox audit callback cannot leave cancellation waiting on a never-settling promise',async t=>{
 const controller=new AbortController(),reason=Object.freeze({cancel:'pending-audit'}),io=await replay(t)
 let timer
 try{await assert.rejects(io.run({signal:controller.signal,onAudit:()=>{timer=setTimeout(()=>controller.abort(reason),5);return new Promise(()=>{})}}),error=>error===reason)}
 finally{clearTimeout(timer)}
})

test('Cypherox registered maxJobs caps returned roles without discarding native inventory evidence',async t=>{
 const io=await replay(t),jobs=await io.run({maxJobs:1})
 assert.equal(jobs.length,1);assert.equal(jobs[0].jobId,'1')
 assert.equal(jobs.nativeCollectionEvidence.observedListingCount,9)
 assert.equal(jobs.nativeCollectionEvidence.jobLimitOmittedCount,8)
 assert.equal(io.reads.filter(r=>r.url===feed).length,2)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('Cypherox registered maxRequests includes the initial dispatch request',async t=>{
 const io=await replay(t)
 await assert.rejects(io.run({maxRequests:1}),/request budget/i)
 assert.equal(io.reads.length,1)
})

test('Cypherox registered request budget cannot return unreconciled opening-only jobs',async t=>{
 const io=await replay(t)
 await assert.rejects(io.run({maxRequests:16}),/request budget/i)
 assert.equal(io.reads.length,16)
 assert.equal(io.reads.filter(r=>r.url===feed).length,1)
})

test('Cypherox sufficient caller request budget retains genuine full closing capture',async t=>{
 const io=await replay(t),jobs=await io.run({maxRequests:29,maxJobs:0})
 assert.equal(io.reads.length,29);assert.equal(jobs.length,9)
 assert.equal(jobs.nativeCollectionEvidence.closingMatches,true)
})
