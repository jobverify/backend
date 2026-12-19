import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import test,{mock} from 'node:test'
import {run} from './script.js'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url))))
const response=p=>Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
// The original metadata-free source receives the same genuine pages offline.
// This exposes its whole-list foreign-card failure without a network fallback.
mock.method(globalThis,'fetch',async url=>{const p=fixture.originals.find(r=>r.url===String(url));assert.ok(p,'Uncaptured network forbidden');return response(p)})
function transport(change){
 const calls=[]
 return {calls,fetchImpl:async(url,init)=>{
  calls.push(url);assert.ok(calls.length<=8);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
  const p=structuredClone(fixture.originals[(calls.length-1)%4]);assert.equal(url,p.url);change?.(p,calls.length)
  return response(p)
 }}
}
const execute=io=>run({fetchImpl:io.fetchImpl,requestIntervalMs:0})
const rewrite=(p,change)=>{p.bodyBase64=Buffer.from(change(Buffer.from(p.bodyBase64,'base64').toString())).toString('base64')}
function jobsCarrier(p,change){
 rewrite(p,html=>{
  const doc=readNativeDocument(html,{sourceRanges:true}),node=doc.nodes(n=>n.tag==='input'&&n.attrs.id==='jobs')[0],rows=JSON.parse(node.attrs.value);change(rows)
  const value=JSON.stringify(rows).replaceAll('&','&amp;').replaceAll('"','&#34;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll("'",'&#39;')
  const open=html.slice(node.sourceStart,node.sourceOpenEnd),updated=open.replace(/value="[^"]*"/,()=>`value="${value}"`)
  return html.slice(0,node.sourceStart)+updated+html.slice(node.sourceOpenEnd)
 })
}
test('InfoCusp current fixture preserves four genuine separate discovery acquisitions',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.originals.length,4);assert.equal(fixture.assembledFromSeparatePhysicalAcquisitions,true)
 for(const key of ['validCurrentCheck','registeredCurrentVacancyRun','completeCurrentCohortVerified','publisherProgramsExecuted'])assert.equal(fixture[key],false)
})
test('InfoCusp current registered collection retains six explicitly Indian roles alongside one foreign role',async()=>{
 const io=transport(),provider=getScraperCatalog().find(p=>p.source==='infocuspinnovations'),jobs=await createCatalogScraper(provider).run({fetchImpl:io.fetchImpl,requestIntervalMs:0})
 assert.equal(io.calls.length,8);assert.equal(jobs.length,6);assert.ok(jobs.every(j=>j.country==='India'&&j.sourceCountryInferredFromCity===false&&j.sourceDetailComplete===true&&j.jobDescription.length>1000))
 assert.deepEqual(jobs.map(j=>j.jobId),['218338000001408192','218338000002136301','218338000001733363','218338000001995189','218338000002233047','218338000001027012'])
 assert.equal(jobs.at(-1).sourceNativePayload.Job_Description.length,1873)
 const audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs),observation=readSourceObservationEvidence(jobs,'infocuspinnovations')
 assert.equal(audit.observedRecordCount,7);assert.equal(audit.heldRecords.length,0);assert.equal(audit.foreignRecords.length,1);assert.equal(audit.foreignRecords[0].jobId,'218338000001814761')
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.fullNativeModelClosingEqual,true)
 assert.equal(inventory.listingComplete,false);assert.equal(inventory.reportedTotal,null);assert.equal(observation.observedVacancyCount,7)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
for(const [label,mutation]of [
 ['missing country',r=>{r.Country=null}],
 ['unknown country',r=>{r.Country='Undecided'}],
 ['contradictory written country',r=>{r.Location=['Pune, Japan']}],
 ['different full criteria',r=>{r.Job_Description+=' Additional uncorroborated requirement.'}],
 ['different title',r=>{r.Posting_Title='Changed role'}],
 ['unpublished role',r=>{r.Publish=false}],
 ['impossible publication date',r=>{r.Date_Opened='2026-02-30'}],
 ['unreviewed role schema',r=>{r.UnreviewedCriterion='new'}]
])test('InfoCusp holds a '+label+' while retaining the other five India roles',async()=>{
 const io=transport((p,n)=>{if(n%4===3)jobsCarrier(p,rows=>mutation(rows[0]))}),jobs=await execute(io)
 assert.equal(jobs.length,5);assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,1);assert.equal(jobs.nativeCollectionEvidence.heldRecords[0].jobId,'218338000001408192');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('InfoCusp explicit US worksite is not promoted by a contradictory India field',async()=>{
 const io=transport((p,n)=>{if(n%4===3)jobsCarrier(p,rows=>{rows.find(r=>r.id==='218338000001814761').Country='India'})}),jobs=await execute(io)
 assert.equal(jobs.length,6);assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,1);assert.equal(jobs.nativeCollectionEvidence.foreignRecords.length,0)
})
test('InfoCusp explicitly foreign country is excluded without using a city inference',async()=>{
 const io=transport((p,n)=>{if(n%4===3)jobsCarrier(p,rows=>{rows[0].Country='Japan'})}),jobs=await execute(io)
 assert.equal(jobs.length,5);assert.equal(jobs.nativeCollectionEvidence.foreignRecords.length,2)
})
test('InfoCusp duplicate native IDs stop ambiguous reconciliation',async()=>{
 const io=transport((p,n)=>{if(n===3)jobsCarrier(p,rows=>{rows[1].id=rows[0].id})})
 await assert.rejects(execute(io),/duplicate|membership|identity/i)
})
test('InfoCusp another employer application is held at the affected card',async()=>{
 const io=transport((p,n)=>{if(n%4===2)rewrite(p,s=>s.replace('https://infocusp.zohorecruit.in/jobs/Careers/218338000001408192/','https://another.zohorecruit.in/jobs/Careers/218338000001408192/'))}),jobs=await execute(io)
 assert.equal(jobs.length,5);assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,1)
})
test('InfoCusp changed accordion programme cannot activate hidden descriptions',async()=>{
 const io=transport((p,n)=>{if(n===2)rewrite(p,s=>s.replace('n.setAttribute("aria-hidden",String(t))','n.setAttribute("aria-hidden","true")'))})
 await assert.rejects(execute(io),/accordion|controller|programme/i);assert.equal(io.calls.length,2)
})
test('InfoCusp changed complete native client is not accepted from matching snippets',async()=>{
 const io=transport((p,n)=>{if(n===4)rewrite(p,s=>s+'\n/* unreviewed programme */')})
 await assert.rejects(execute(io),/client|programme/i);assert.equal(io.calls.length,4)
})
test('InfoCusp closing native record disagreement stops the current collection',async()=>{
 const io=transport((p,n)=>{if(n===7)jobsCarrier(p,rows=>{rows[0].Date_Opened='2026-12-19'})})
 await assert.rejects(execute(io),/closing/i);assert.equal(io.calls.length,8)
})
for(const status of [401,403,429])test('InfoCusp current '+status+' stops before body consumption or retry',async()=>{
 let calls=0,bodyReads=0,cancels=0
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async url=>{calls++;return{status,url,headers:new Headers({'content-type':'text/html'}),body:{getReader(){bodyReads++;throw Error('Denied entity')},cancel(){cancels++;return Promise.resolve()}}}}}),e=>e.httpStatus===status)
 assert.equal(calls,1);assert.equal(bodyReads,0);assert.equal(cancels,1)
})
test('InfoCusp current mixed metadata-free callbacks reject before any read',async()=>{
 const io=transport();let called=0
 await assert.rejects(run({fetchImpl:io.fetchImpl,fetchText:()=>{called++},requestIntervalMs:0}),/unsupported metadata-free/i)
 assert.equal(called,0);assert.equal(io.calls.length,0)
})
