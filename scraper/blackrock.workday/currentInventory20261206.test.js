import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runCurrentNative,parseCurrentRole} from './currentNative20261119.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-20261206.json.gz',import.meta.url))))
const html=p=>Buffer.from(p.rawBodyBase64,'base64').toString()
const replay=(mutate=()=>{})=>{
 const queues=new Map(),calls=[]
 for(const p of fixture.responses){if(!queues.has(p.url))queues.set(p.url,[]);queues.get(p.url).push(p)}
 return {calls,now:()=>fixture.capturedAt,requestIntervalMs:0,fetchImpl:async url=>{
  const p=queues.get(url)?.shift();assert.ok(p,'Uncaptured current request '+url);calls.push(url)
  const value={...p,body:html(p)};mutate(value)
  return Object.defineProperty(new Response(value.body,{status:value.status,headers:value.headers}),'url',{value:p.finalUrl})
 }}
}
test('current native role headers remain unique when the criteria repeats the title',()=>{
 for(const id of ['103817108560','103817107424','104032988160']){
  const row=fixture.audit.listings.find(r=>r.publisherJobId===id),job=parseCurrentRole(html(fixture.responses.find(p=>p.url===row.sourceUrl)),row,fixture.capturedAt)
  assert.equal(job.country,'India');assert.equal(job.sourceDetailComplete,true)
 }
})
test('all39 current original India descriptions preserve reviewed inherited-font and text-color declarations',()=>{
 const jobs=fixture.audit.listings.map(row=>parseCurrentRole(html(fixture.responses.find(p=>p.url===row.sourceUrl)),row,fixture.capturedAt))
 assert.equal(jobs.filter(j=>j.sourceDetailComplete).length,39)
})
test('declared public checkbox protocol covers all four India pages and all39 own criteria through the source entrypoint',async()=>{
 const options=replay(),jobs=await runCurrentNative(options),e=readInventoryEvidence(jobs)
 assert.equal(jobs.length,39);assert.ok(jobs.every(j=>j.sourceDetailComplete));assert.equal(e.status,'complete-inventory')
 assert.equal(e.indiaFacetCount,39);assert.equal(e.listingComplete,true);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(jobs.nativeCollectionEvidence.heldNativeRows.length,0);assert.equal(options.calls.length,fixture.responses.length)
})
test('country facet/count disagreement stops qualification of an incomplete public inventory',async()=>{
 await assert.rejects(runCurrentNative(replay(p=>{if(p.url.endsWith('/search-jobs'))p.body=p.body.replace(/(data-id="1269750"[^>]*data-count=")39"/,'$138"')})))
})
test('a changed native next-page handler cannot silently retain the reviewed page-request semantics',async()=>{
 await assert.rejects(runCurrentNative(replay(p=>{if(p.url.endsWith('/search.js'))p.body=p.body.replace('searchOptions.CurrentPage++;','searchOptions.CurrentPage += 2;')})),/pagination|next-page/i)
})
test('repeated criteria title cannot replace a hidden native primary heading',()=>{
 const row=fixture.audit.listings[0],body=html(fixture.responses.find(p=>p.url===row.sourceUrl)).replace('<h1 class="ajd_header__job-title"','<h1 hidden class="ajd_header__job-title"')
 assert.throws(()=>parseCurrentRole(body,row,fixture.capturedAt),/title|presentation/)
})
test('unreviewed hidden criteria never inherit complete-description health',()=>{
 const row=fixture.audit.listings.find(r=>r.publisherJobId==='104080547760'),body=html(fixture.responses.find(p=>p.url===row.sourceUrl)).replaceAll('font-size:inherit','font-size:0;opacity:0')
 assert.throws(()=>parseCurrentRole(body,row,fixture.capturedAt),/hidden|incomplete/)
})
