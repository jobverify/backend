import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-native-20261219.json.gz',import.meta.url)))),API='https://boards-api.greenhouse.io/v1/boards/dialpad/',first=fixture.nativeCollectionEvidence.opening.jobs[0].id
function replay(change=()=>{},{onAudit,signal}={}){
 let index=0;const counts=new Map(),r={calls:[]}
 r.run=()=>createCatalogScraper(getScraperCatalog().find(p=>p.source==='dialpad')).run({onAudit,signal,fetchImpl:async(url,init)=>{
  const p=structuredClone(fixture.packets[index++]);assert.ok(p,'No extra read');assert.equal(url,p.url);assert.equal(init.method,'GET');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'manual');r.calls.push(url)
  const visit=(counts.get(url)??0)+1;counts.set(url,visit);p.html=Buffer.from(p.bodyBase64,'base64').toString();change(p,url,visit)
  return Object.defineProperty(new Response(p.html,{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
 }})
 return r
}
test('registered Dialpad genuine61-read pair retains all17 full native roles and exact native audit',async()=>{
 const r=replay(),jobs=await r.run(),inventory=readInventoryEvidence(jobs)
 assert.equal(r.calls.length,61);assert.equal(jobs.length,0);assert.equal(inventory.reportedTotal,17);assert.equal(inventory.indiaFacetCount,0);assert.equal(inventory.listingComplete,true);assert.equal(inventory.lifecycleCleanupAllowed,false)
 assert.deepEqual(jobs.nativeCollectionEvidence,fixture.nativeCollectionEvidence);assert.deepEqual(jobs.sourceAudit,fixture.sourceAudit)
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false);assert.equal(jobs.nativeCollectionEvidence.sourceCompanyWideScopeComplete,false)
})
for(const [label,change]of [['unknown country',row=>{row.location.name='Unknown workplace'}],['explicit India',row=>{row.location.name='Bengaluru, India'}],['unread criteria image',row=>{row.content+='&lt;img src="https://foreign.invalid/mandatory-criteria.png"&gt;'}]])test('current Dialpad '+label+' holds scope and preserves all observed native records',async()=>{
 const r=replay((p,url)=>{if(!url.startsWith(API+'jobs'))return;const value=JSON.parse(p.html);for(const row of value.jobs??[value])if(row.id===first)change(row);p.html=JSON.stringify(value)})
 const jobs=await r.run(),inventory=readInventoryEvidence(jobs);assert.equal(r.calls.length,61);assert.equal(jobs.nativeCollectionEvidence.opening.jobs.length,17);assert.ok(jobs.nativeCollectionEvidence.failures.length);assert.equal(inventory.listingComplete,false);assert.equal(inventory.indiaFacetCount,null);assert.equal(inventory.lifecycleCleanupAllowed,false)
})
test('current Dialpad closing full detail drift is retained and prevents a foreign-only completion',async()=>{
 const r=replay((p,url,visit)=>{if(url===API+'jobs/'+first+'?content=true'&&visit===2){const value=JSON.parse(p.html);value.content+='&lt;p&gt;Additional mandatory certification.&lt;/p&gt;';p.html=JSON.stringify(value)}})
 const jobs=await r.run();assert.equal(r.calls.length,61);assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.ok(jobs.nativeCollectionEvidence.failures.some(f=>f.phase==='final-closing'));assert.notDeepEqual(jobs.nativeCollectionEvidence.details,jobs.nativeCollectionEvidence.closingDetails)
})
test('current Dialpad completed native acquisition cannot return after the original monotonic deadline',async t=>{
 let clock=0;t.mock.method(performance,'now',()=>clock);const r=replay(()=>{},{onAudit:()=>{clock=240001}});await assert.rejects(r.run(),e=>e.name==='TimeoutError');assert.equal(r.calls.length,61)
})
