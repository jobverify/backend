import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-loader-20261218.json.gz',import.meta.url)))),careers='https://www.headout.com/careers/',publisher='https://www.headout.com/brand-pages/api/open-roles/',native='https://api.ashbyhq.com/posting-api/job-board/headout'
const programURLs=fixture.packets.filter(p=>p.url.includes('.js')).map(p=>p.url),nativePayload=JSON.parse(Buffer.from(fixture.packets.find(p=>p.url===native).bodyBase64,'base64').toString())
async function replay(mutate=()=>{}){
 const calls=[],occurrences=new Map(),read=async(url,init)=>{
  calls.push(url);assert.equal(init?.method??'GET','GET');assert.equal(init?.body,undefined)
  const p=fixture.packets.find(p=>p.url===url);assert.ok(p,'Only original declared responses: '+url)
  const nth=(occurrences.get(url)??0)+1;occurrences.set(url,nth)
  let body=Buffer.from(p.bodyBase64,'base64').toString();body=mutate(url,body,nth)??body;return body
 }
 const jobs=await createCatalogScraper(getScraperCatalog().find(p=>p.source==='headout')).run({now:()=>fixture.startedAt,fetchText:read,fetchJson:async(url,init)=>JSON.parse(await read(url,init))})
 return{jobs,calls}
}
test('current declared Headout December18 programs recover five India roles while retaining the unresolved native role and all original records',async()=>{
 const {jobs,calls}=await replay();assert.equal(jobs.length,5);assert.equal(calls.length,12)
 assert.deepEqual(jobs.nativeCollectionEvidence.nativePayload,nativePayload);assert.equal(jobs.nativeCollectionEvidence.nativeRecords.length,15)
 assert.ok(jobs.nativeCollectionEvidence.nativeRecords.some(r=>r.id==='db1d07a0-3901-4500-bb9d-0bea23ae2e65'&&r.address===null))
 for(const job of jobs){assert.deepEqual(job.nativeSourceRecord,nativePayload.jobs.find(r=>r.id===job.jobId));assert.equal(job.country,'India');assert.equal(job.scrapedAt,fixture.startedAt);assert.ok(job.jobDescription.length>100);assert.equal(job.lifecycleCleanupAllowed,false)}
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(readInventoryEvidence(jobs).indiaFacetCount,null);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(calls.some(url=>url.includes('greenhouse')),false)
 for(const url of programURLs)assert.equal(calls.filter(value=>value===url).length,2)
})
for(const url of programURLs)for(const phase of ['opening','closing'])test('current Headout holds changed complete '+phase+' '+url.split('/').at(-1),async()=>{
 await assert.rejects(replay((at,body,nth)=>at===url&&nth===(phase==='opening'?1:2)?body+';globalThis.changedPublicClient=true':body),/unreviewed (?:jobs|publisher route|HTTP) client contract/)
})
for(const markup of ['<base hidden href="https://foreign.invalid/">','<div hidden><base href="https://foreign.invalid/"></div>','<script hidden>globalThis.changedContext=true</script>','<div hidden><script src="https://foreign.invalid/extra.js"></script></div>'])test('current Headout holds additional browser-active carrier '+markup,async()=>{
 await assert.rejects(replay((url,body)=>url===careers?body.replace('<head>',m=>m+markup):body),/declaration context changed/)
})
test('current Headout keeps true HTML template declarations inert',async()=>{
 const {jobs}=await replay((url,body)=>url===careers?body.replace('<head>','<head><template><base href="https://foreign.invalid/"><script>globalThis.changedContext=true</script></template>'):body);assert.equal(jobs.length,5)
})
for(const kind of ['publisher','native','closing-native'])test('current Headout rejects '+kind+' identity or closing disagreement',async()=>{
 await assert.rejects(replay((url,body,nth)=>{
  if(kind==='publisher'&&url===publisher){const p=JSON.parse(body);p.roles[0].url=p.roles[0].url.replace('/headout/','/other/');return JSON.stringify(p)}
  if(url===native&&(kind==='native'||kind==='closing-native'&&nth===2)){const p=JSON.parse(body);p.jobs[0].title+=' Changed';return JSON.stringify(p)}return body
 }),/identity|conflict|changed during extraction/)
})
const targetId='5a03150b-3557-4a55-8ab5-d56a60b6d221'
for(const markup of [
 '<p style="background-image:url(https://foreign.invalid/mandatory-requirements.png);height:600px">Additional mandatory job requirements</p>',
 '<p style="background-image:u\\72l(https://foreign.invalid/mandatory-requirements.png)">Additional mandatory job requirements</p>',
 '<p style="background-image:image-set(\'https://foreign.invalid/mandatory-requirements.png\' 1x)">Additional mandatory job requirements</p>',
 '<p style="--criteria-image:url(https://foreign.invalid/mandatory-requirements.png);background:var(--criteria-image)">Additional mandatory job requirements</p>',
 '<p background="https://foreign.invalid/mandatory-requirements.png">Additional mandatory job requirements</p>',
 '<p class="external-criteria-image">Additional mandatory job requirements</p>',
 '<link rel="stylesheet" href="https://foreign.invalid/requirements.css">',
 '<p style="color:transparent">Additional mandatory job requirements</p>',
 '<a href="https://foreign.invalid/mandatory-requirements%2Epdf">Additional mandatory job requirements in attached PDF</a>',
 '<a href="https://foreign.invalid/mandatory-requirements%252Epdf">Additional mandatory job requirements in attached PDF</a>',
 '<a href="https://foreign.invalid/mandatory-requirements">Additional mandatory job requirements</a>',
])test('current Headout holds unread criteria presentation carrier '+markup,async()=>{
 let original
 const {jobs,calls}=await replay((url,body)=>{if(url!==native)return body;const p=JSON.parse(body);p.jobs.find(r=>r.id===targetId).descriptionHtml+=markup;original=p;return JSON.stringify(p)})
 assert.equal(calls.length,12);assert.equal(jobs.length,4);assert.equal(jobs.some(j=>j.jobId===targetId),false)
 assert.deepEqual(jobs.nativeCollectionEvidence.nativePayload,original);const held=jobs.nativeCollectionEvidence.heldRecords.find(r=>r.jobId===targetId);assert.ok(held);assert.deepEqual(held.nativeRecord,original.jobs.find(r=>r.id===targetId));assert.ok(held.reasons.some(r=>r.startsWith('native-full-criteria-unverified:')))
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true);for(const job of jobs)assert.equal(job.sourceDetailComplete,true)
})
for(const kind of ['hidden-criteria','unread-image','employment-conflict','workplace-conflict'])test('current Headout retains healthy roles while holding '+kind+' full-criteria/native-publisher disagreement',async()=>{
 let original
 const {jobs}=await replay((url,body)=>{if(url!==native)return body;const p=JSON.parse(body),role=p.jobs.find(r=>r.id===targetId);if(kind==='hidden-criteria')role.descriptionHtml='<div hidden>'+role.descriptionHtml+'</div>';if(kind==='unread-image')role.descriptionHtml+='<img src="https://foreign.invalid/mandatory-requirements.png" alt="Additional mandatory job requirements">';if(kind==='employment-conflict')role.employmentType='PartTime';if(kind==='workplace-conflict')role.workplaceType='Remote';original=p;return JSON.stringify(p)})
 assert.equal(jobs.length,4);assert.equal(jobs.some(j=>j.jobId===targetId),false);assert.deepEqual(jobs.nativeCollectionEvidence.nativePayload,original);assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(r=>r.jobId===targetId));assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true);for(const job of jobs)assert.equal(job.sourceDetailComplete,true)
})
for(const markup of ['<iframe hidden src="https://foreign.invalid/jobs"></iframe>','<div hidden><iframe src="https://foreign.invalid/jobs"></iframe></div>','<object hidden data="https://foreign.invalid/jobs"></object>'])test('current Headout holds unreviewed delegated recruiting document '+markup,()=>assert.rejects(replay((url,body)=>url===careers?body.replace('<head>',m=>m+markup):body),/declaration context changed/))
test('current Headout actual template delegated documents remain inert',async()=>{const {jobs}=await replay((url,body)=>url===careers?body.replace('<head>','<head><template><iframe src="https://foreign.invalid/jobs"></iframe></template>'):body);assert.equal(jobs.length,5)})
for(const mode of ['fulfilled','rejected'])test('Headout original monotonic deadline holds after a synchronous '+mode+' source read even when its timer is starved',async()=>{
 let reads=0;const read=async url=>{reads++;const until=performance.now()+50;while(performance.now()<until){ /* Exercise timer starvation. */ }if(mode==='rejected')throw Error('source rejected after blocking');const p=fixture.packets.find(p=>p.url===url);assert.ok(p);return Buffer.from(p.bodyBase64,'base64').toString()}
 await assert.rejects(createCatalogScraper(getScraperCatalog().find(p=>p.source==='headout')).run({timeoutMs:10,now:()=>fixture.startedAt,fetchText:read,fetchJson:async url=>JSON.parse(await read(url))}),e=>e.name==='TimeoutError');assert.equal(reads,1)
})
test('Headout exact frozen caller reason wins after a synchronous aborting source read',async()=>{
 const controller=new AbortController(),reason=Object.freeze({caller:'headout-current-review'});let reads=0
 const read=async()=>{reads++;const until=performance.now()+30;while(performance.now()<until){ /* Exercise timer starvation. */ }controller.abort(reason);throw Error('transport rejected after caller cancellation')}
 await assert.rejects(createCatalogScraper(getScraperCatalog().find(p=>p.source==='headout')).run({signal:controller.signal,timeoutMs:10,fetchText:read}),e=>e===reason);assert.equal(reads,1)
})
