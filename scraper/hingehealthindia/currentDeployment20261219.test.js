import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {parse} from 'acorn'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-20261219/originals.json.gz',import.meta.url))))
const byURL=new Map(fixture.packets.map(p=>[p.url,p])),culture='https://www.hingehealth.com/about/culture-and-engagement/',careers='https://www.hingehealth.com/about/careers/',board='https://jobs.ashbyhq.com/hinge-health',api='https://api.ashbyhq.com/posting-api/job-board/hinge-health',id='8bfabfb5-5e65-4781-9991-accef77b4295'
const harness=(mutate=()=>{})=>{const calls=[],counts=new Map();return{calls,fetchImpl:async(url,init={})=>{
 assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
 const p=byURL.get(String(url));assert.ok(p,'Only genuine declared originals: '+url)
 const seen=(counts.get(url)??0)+1;counts.set(url,seen);const state={url:String(url),seen,status:p.status,headers:structuredClone(p.headers),body:Buffer.from(p.bodyBase64,'base64').toString(),calls};mutate(state);calls.push(String(url))
 return Object.defineProperties(new Response(state.body,{status:state.status,headers:state.headers}),{url:{value:state.url},redirected:{value:false}})
}}}
// The old registered module has no fetchImpl seam. A global fixture fallback
// ensures RED exercises its real current-culture failure without any network.
const current=async(io,options={})=>{const previous=globalThis.fetch;globalThis.fetch=io.fetchImpl;try{return await run({...options,fetchImpl:io.fetchImpl})}finally{globalThis.fetch=previous}}
test('current corporate migration recovers four full native India roles with permanent coverage holds',async()=>{
 const io=harness(),jobs=await current(io),a=jobs.nativeCollectionEvidence,e=readInventoryEvidence(jobs)
 assert.equal(jobs.length,4);assert.ok(jobs.every(j=>j.country==='India'&&j.sourceDetailComplete===true&&j.sourceScopeComplete===false&&j.lifecycleCleanupAllowed===false))
 assert.equal(a.openingRecords.length,77);assert.deepEqual(a.openingRecords,a.closingRecords);assert.deepEqual(a.openingRecords,a.finalRecords)
 assert.equal(a.details.length,4);assert.equal(a.closingDetails.length,4);assert.equal(e.listingComplete,false);assert.equal(e.reportedTotal,null);assert.equal(e.indiaFacetCount,null);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.deepEqual(io.calls.slice(0,2),[culture,careers]);assert.ok(a.scopeReasons.includes('company-wide-recruitment-scope-unqualified'))
 assert.ok(jobs.every(j=>j.sourceNativePayload.descriptionHtml===j.sourceDescriptionHTML&&j.sourceNativeDetailPayload.descriptionHtml===j.sourceDescriptionHTML))
})
test('changed corporate executable or hidden handoff context stops before native reads',async()=>{
 for(const suffix of ['<style>a{display:none}</style>','<script>window.location="https://example.invalid"</script>','<iframe src="https://example.invalid"></iframe>']){
  const io=harness(s=>{if(s.url===careers)s.body=s.body.replace('</body>',suffix+'</body>')});await assert.rejects(current(io),/corporate.*context/i);assert.equal(io.calls.length,2)
 }
})
test('an absent native country remains unknown without replacing it from Bengaluru',async()=>{
 const io=harness(s=>{if(s.url===api){const p=JSON.parse(s.body);delete p.jobs.find(r=>r.id===id).address.postalAddress.addressCountry;s.body=JSON.stringify(p)}}),jobs=await current(io),a=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,3);assert.ok(!jobs.some(j=>j.jobId===id));assert.ok(a.heldRecords.some(r=>r.jobId===id));assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('the second genuine opaque support-token variant preserves the unchanged recruitment chain and explicit support hold',async()=>{
 const variant=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-20261219/culture-variant.json.gz',import.meta.url)))).packet,io=harness(s=>{if(s.url===culture)s.body=Buffer.from(variant.bodyBase64,'base64').toString()}),jobs=await current(io)
 assert.equal(jobs.length,4);assert.ok(jobs.nativeCollectionEvidence.scopeReasons.includes('opaque-support-contact-channel-unqualified'))
 assert.equal(jobs.nativeCollectionEvidence.requests[0].sha256,variant.sha256);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('the second genuine native nonce pair preserves the entire unchanged native context',async()=>{
 const variant=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-20261219/board-nonce-variant.json.gz',import.meta.url)))).packet,io=harness(s=>{if(s.url===board)s.body=Buffer.from(variant.bodyBase64,'base64').toString()}),jobs=await current(io)
 assert.equal(jobs.length,4);assert.equal(jobs.nativeCollectionEvidence.openingRecords.length,77);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('mismatched or missing CSP nonce declarations do not authorize the native loader',async()=>{
 for(const replacement of ['<script nonce="'+ 'N'.repeat(43)+'"','<script']){
  const io=harness(s=>{if(s.url===board)s.body=s.body.replace(/<script nonce="[^"]+"/,replacement)});await assert.rejects(current(io),/nonce|context|program/)
 }
})
const changeAPI=(state,change)=>{if(state.url===api){const payload=JSON.parse(state.body);change(payload);state.body=JSON.stringify(payload)}}
const changeApp=(state,change)=>{const start=state.body.indexOf('window.__appData = ');assert.ok(start>=0);const raw=state.body.slice(start),init=parse(raw.slice(0,raw.indexOf('</script>')),{ecmaVersion:'latest'}).body[0].expression.right,payload=JSON.parse(raw.slice(init.start,init.end));change(payload);state.body=state.body.slice(0,start+init.start)+JSON.stringify(payload)+raw.slice(init.end)}
test('new native board scope fields require review instead of being silently elided',async()=>{
 const io=harness(s=>{if(s.url===board)changeApp(s,p=>{p.jobBoard.unreviewedRecruitmentScope={country:'India',moreRoles:true}})})
 await assert.rejects(current(io),/board.*(?:scope|context)|unreviewed/i)
})
test('the source absolute deadline is enforced during a continuously resolving fixture acquisition',async()=>{
 const io=harness();await assert.rejects(current(io,{sourceTimeoutMs:1}),error=>error.name==='TimeoutError')
})
for(const country of ['United States',null,{name:'India'}])test('contradictory or malformed native country '+JSON.stringify(country)+' cannot qualify a known India role',async()=>{
 const io=harness(s=>changeAPI(s,p=>{p.jobs.find(r=>r.id===id).address.postalAddress.addressCountry=country})),jobs=await current(io)
 assert.equal(jobs.length,3);assert.ok(!jobs.some(j=>j.jobId===id));assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(r=>r.jobId===id))
})
test('changed complete written criteria stay held with the original raw clause retained',async()=>{
 const clause='<p>Applicants may instead work anywhere in Asia or the United States.</p>',io=harness(s=>changeAPI(s,p=>{p.jobs.find(r=>r.id===id).descriptionHtml+=clause})),jobs=await current(io)
 assert.equal(jobs.length,3);const held=jobs.nativeCollectionEvidence.heldRecords.find(r=>r.jobId===id);assert.ok(held.nativeRecord.descriptionHtml.endsWith(clause));assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
for(const mutation of [s=>{s.body=s.body.replace('<script nonce=','<script type="application/json" nonce=')},s=>{s.body=s.body.replace('</script>','window.__otherRecruitment=true;</script>')},s=>{s.body=s.body.replace('</body>','<svg><template><script>window.__otherRecruitment=true</script></template></svg></body>')}])test('changed native execution type, whole loader or foreign subtree context stops collection',async()=>{
 const io=harness(s=>{if(s.url===board)mutation(s)});await assert.rejects(current(io),/native.*(?:context|program|assignment)/i)
})
test('a closing stylesheet byte change invalidates the current observation',async()=>{
 const css=fixture.packets.find(p=>p.url.endsWith('.css')).url,io=harness(s=>{if(s.url===css&&s.seen===2)s.body+='/* added context */'})
 await assert.rejects(current(io),/programme|stylesheet|asset/)
})
test('an unreviewed detail criteria channel is not discarded from a healthy record',async()=>{
 const io=harness(s=>{if(s.url===board+'/'+id)changeApp(s,p=>{p.posting.compensationPhilosophyHtml='<p>Additional country eligibility applies.</p>'})})
 await assert.rejects(current(io),/detail.*criteria|identity/)
})
test('native calendar overflow is rejected before mapping',async()=>{
 const io=harness(s=>changeAPI(s,p=>{p.jobs.find(r=>r.id===id).publishedAt='2026-02-30T00:00:00.000+00:00'}));await assert.rejects(current(io),/calendar date/)
})
test('a foreign employer application URL is not a real current apply route',async()=>{
 const io=harness(s=>changeAPI(s,p=>{p.jobs.find(r=>r.id===id).applyUrl='https://jobs.ashbyhq.com/other/'+id+'/application'}));await assert.rejects(current(io),/URL identity/)
})
test('the final native census is checked after all closing full criteria',async()=>{
 const io=harness(s=>{if(s.url===api&&s.seen===3)changeAPI(s,p=>{p.jobs.pop()})});await assert.rejects(current(io),/membership|census/)
 assert.equal(io.calls.filter(url=>url.startsWith(board+'/')).length,8)
})
test('a zero observation remains a held configured observation with no verified zero or cleanup',async()=>{
 const io=harness(s=>{if(s.url===board)changeApp(s,p=>{p.jobBoard.jobPostings=[]});changeAPI(s,p=>{p.jobs=[]})}),jobs=await current(io),e=readInventoryEvidence(jobs)
 assert.equal(jobs.length,0);assert.equal(e.status,'coverage-gap');assert.equal(e.reportedTotal,null);assert.equal(e.indiaFacetCount,null);assert.equal(e.listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
for(const key of ['maxJobs','maxPages'])for(const value of [0,-1,1])test('unsupported '+key+'='+value+' never manufactures a capped inventory',async()=>{
 const io=harness();await assert.rejects(current(io,{[key]:value}),/caps are unsupported/);assert.equal(io.calls.length,0)
})
