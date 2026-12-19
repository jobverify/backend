import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-kula-20261218.json.gz',import.meta.url))))
async function replay(change=()=>{},options={}){const calls=[],seen=new Map();const jobs=await createCatalogScraper(getScraperCatalog().find(p=>p.source==='bukuwarung')).run({requestIntervalMs:0,now:()=>fixture.capturedAt,...options,fetchImpl:async url=>{const index=seen.get(url)??0;seen.set(url,index+1);const p=structuredClone(fixture.packets.filter(p=>p.requestedURL===url)[index]);assert.ok(p,'Only source-authored current URLs '+url+' #'+index);calls.push(url);change(p,url,index);const r=new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers});Object.defineProperty(r,'url',{value:p.url});return r}});return{jobs,calls}}
const edit=(p,fn)=>{const old=Buffer.from(p.bodyBase64,'base64').toString(),next=fn(old);assert.notEqual(old,next);p.bodyBase64=Buffer.from(next).toString('base64')}
test('current Kula handoff recovers four independently hydrated India roles and retains the99 observed records',async()=>{const{jobs,calls}=await replay(),audit=jobs.nativeCollectionEvidence;assert.deepEqual(jobs.map(j=>j.jobId),['34964','34965','35040','37861']);assert.equal(audit.nativeOpeningRecords.length,99);assert.equal(audit.nativeClosingRecords.length,99);assert.equal(audit.openingClosingMatched,true);assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.lifecycleCleanupAllowed,false);assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.ok(!calls.some(url=>url.includes('darwinbox')));for(const job of jobs){assert.equal(job.country,'India');assert.equal(job.sourceDescription,job.sourceNativeRecord.ats_job.job_description);assert.equal(job.sourceNativeJobPosting.description,job.sourceDescription);assert.equal(job.sourceNativeJobPosting.identifier.value,job.jobId);assert.equal(job.sourceDetailComplete,true);assert.equal(job.sourceScopeComplete,false);assert.equal(job.lifecycleCleanupAllowed,false);assert.equal(job.sourceRenderedApplicationQualified,false)}})
test('all current mixed-country and foreign observations stay held with raw records',async()=>{const{jobs}=await replay();const mixed=jobs.nativeCollectionEvidence.heldRecords.find(r=>r.record.id===34998);assert.equal(mixed.reason,'mixed-or-unqualified-workplace-country');assert.equal(mixed.record.ats_job.offices.length,2)})
for(const kind of ['country','closing','account','denial','inert'])test('current Kula keeps '+kind+' changes held',async()=>{if(kind==='country'){const{jobs}=await replay((p,url)=>{if(url==='https://careers.kula.ai/bukuwarung')edit(p,s=>s.replaceAll('Bengaluru, Karnataka, India','Bengaluru, Karnataka'))});assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs).listingComplete,false);return}await assert.rejects(replay((p,url,index)=>{if(kind==='closing'&&index===1&&url==='https://careers.kula.ai/bukuwarung')edit(p,s=>s.replaceAll('Senior Software Engineer (Android)','Changed native title'));if(kind==='account'&&url==='https://careers.kula.ai/bukuwarung')edit(p,s=>s.replaceAll('1495','1496'));if(kind==='denial'&&url==='https://careers.kula.ai/bukuwarung')p.status=403;if(kind==='inert'&&url==='https://www.bukuwarung.com/career/')edit(p,s=>s.replaceAll('https://careers.kula.ai/bukuwarung','https://foreign.example/bukuwarung'))}),/Buku|buku|native|HTTP|Kula|handoff|declared/i)})
test('a pre-aborted caller preserves its opaque reason without transport',async()=>{const c=new AbortController(),reason=Object.freeze({caller:'Buku'});c.abort(reason);await assert.rejects(replay(undefined,{signal:c.signal}),e=>e===reason)})

test('current registered metadata describes the partial Kula handoff without changing lifecycle authority',()=>{const p=getScraperCatalog().find(p=>p.source==='bukuwarung');assert.equal(p.atsPlatform,'kula-and-legacy-darwinbox');assert.equal(p.sourceScopeComplete,false);assert.equal(p.lifecycleCleanupAllowed,false);assert.equal(p.verifiedPublicJobCount,null);assert.match(p.verifiedSurfaceSummary,/Kula/);assert.match(p.verifiedSurfaceSummary,/partial/i)})
test('all twelve original packets are consumed once, caller cap is applied only after reconciliation',async()=>{const{jobs,calls}=await replay(undefined,{maxJobs:1});assert.equal(calls.length,12);assert.equal(jobs.length,1);assert.equal(jobs.nativeCollectionEvidence.observedVacancyCount,4);assert.equal(jobs.nativeCollectionEvidence.nativeClosingRecords.length,99);assert.equal(readInventoryEvidence(jobs).listingComplete,false)})
for(const change of ['detail-identity','detail-criteria','closing-detail','office-conflict'])test('current native '+change+' cannot qualify a role or completeness',async()=>{if(change==='office-conflict'){const{jobs}=await replay((p,url)=>{if(url==='https://careers.kula.ai/bukuwarung')edit(p,s=>s.replaceAll('Bengaluru, Karnataka, India','Bengaluru, Karnataka, Indonesia'))});assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,false);return}await assert.rejects(replay((p,url,index)=>{if(!url.includes('/34964-'))return;if(change==='detail-identity')edit(p,s=>s.replace('"value":"34964"','"value":"34965"'));if(change==='detail-criteria')edit(p,s=>s.replace('class="css-91q6on"','class="css-91q6on" hidden'));if(change==='closing-detail'&&index===1)edit(p,s=>s.replace('"hiringOrganization":{"@type":"Organization","name":"Bukuwarung"','"hiringOrganization":{"@type":"Organization","name":"Other"'))}),/Buku|native|criteria/i)})
test('a short monotonic whole-source deadline cannot return a parsed inventory',async()=>{await assert.rejects(replay(undefined,{sourceTimeoutMs:20}),e=>e.name==='TimeoutError'&&e.sourceAudit.lifecycleCleanupAllowed===false)})
test('an in-flight caller abort retains its exact opaque reason',async()=>{const c=new AbortController(),reason=Object.freeze({abort:'during-native-response'});await assert.rejects(replay((_p,url)=>{if(url==='https://careers.kula.ai/bukuwarung')c.abort(reason)},{signal:c.signal}),e=>e===reason)})
test('an actual native denial stops that origin immediately without returning a zero',async()=>{const calls=[];await assert.rejects(replay((p,url)=>{calls.push(url);if(url==='https://careers.kula.ai/bukuwarung')p.status=429}),e=>e.status===429&&e.abortRetries===true);assert.deepEqual(calls,['https://www.bukuwarung.com/career/','https://careers.kula.ai/bukuwarung'])})
test('an explicit eleven-request budget cannot skip the final current role',async()=>{await assert.rejects(replay(undefined,{maxRequests:11}),e=>e.sourceAudit.originalResponses.length===11&&e.sourceAudit.lifecycleCleanupAllowed===false)})

const inactiveFlightCarriers={
 json:raw=>'<script type="application/json">'+raw+'</script>',
 jsonld:raw=>'<script type="application/ld+json">'+raw+'</script>',
 text:raw=>'<script type="text/plain">'+raw+'</script>',
 nomodule:raw=>'<script nomodule>'+raw+'</script>',
 external:raw=>'<script src="/inactive-model.js">'+raw+'</script>',
 svg:raw=>'<svg><script>'+raw+'</script></svg>',
 math:raw=>'<math><script>'+raw+'</script></math>',
 mathannotation:raw=>'<math><annotation-xml><script>'+raw+'</script></annotation-xml></math>',
 foreignintegration:raw=>'<svg><foreignObject><script>'+raw+'</script></foreignObject></svg>',
 newancestor:raw=>'<div><script>'+raw+'</script></div>',
 template:raw=>'<template><script>'+raw+'</script></template>',
 inert:raw=>'<div inert><script>'+raw+'</script></div>',
 noscript:raw=>'<noscript><script>'+raw+'</script></noscript>',
}
for(const [name,wrap]of Object.entries(inactiveFlightCarriers))for(const phase of ['opening','closing'])test('original native Flight carrier '+name+' cannot supply '+phase+' authority',async()=>{
 let mutations=0,reads=0
 await assert.rejects(replay((packet,url,index)=>{
  reads++
  if(url!=='https://careers.kula.ai/bukuwarung'||index!==(phase==='opening'?0:1))return
  edit(packet,html=>html.replace(/<script([^>]*)>(self\.__next_f\.push\([\s\S]*?)<\/script>/g,(_whole,attrs,raw)=>{assert.equal(attrs,'');mutations++;return wrap(raw)}))
 }),error=>{
  assert.ok(mutations>0,'mutated authentic original Flight carriers')
  assert.equal(reads,phase==='opening'?2:8,'reject before reading any detail from the unqualified carrier')
  assert.equal(error.sourceAudit.sourceScopeComplete,false)
  assert.equal(error.sourceAudit.lifecycleCleanupAllowed,false)
  const retained=error.sourceAudit.originalResponses.at(-1)
  assert.equal(retained.requestedUrl,'https://careers.kula.ai/bukuwarung')
  assert.ok(Buffer.from(retained.bodyBase64,'base64').toString().includes(wrap('self.__next_f.push(').split('self.__next_f.push(')[0]),'retain the original counterfactual carrier bytes')
  return /Buku|Kula|native/i.test(error.message)
 })
})
