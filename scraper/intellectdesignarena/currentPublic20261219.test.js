import test,{mock} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-public-20261219.json.gz',import.meta.url))))
mock.method(globalThis,'fetch',async()=>{throw Object.assign(Error('Uncaptured network/legacy default transport forbidden'),{abortRetries:true})})
const transport=change=>{const calls=[];return{calls,fetchImpl:async(url,init)=>{calls.push({url,method:init.method,body:init.body});const n=calls.length,p=structuredClone(fixture.packets[(n-1)%12].packet);assert.equal(url,p.url);assert.equal(init.method,(n%12===0?'POST':'GET'));assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');if(init.method==='POST'){assert.deepEqual(JSON.parse(init.body),{CompanyID:'INTELLECT',Flag:'OP'});assert.equal(init.headers['Content-Type'],'application/json');assert.ok(!Object.keys(init.headers).some(k=>/authorization|cookie/i.test(k)))}change?.(p,n);return Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})}}}

test('genuine current portal/client/config/public OP response fixture has no current-closing or company-zero claim',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.assembledFromSeparatePhysicalAcquisitions,true);assert.equal(fixture.validCurrentClosingCheck,false);assert.equal(fixture.publisherProgramsExecuted,false);assert.equal(fixture.packets.length,12)
})
test('registered current source follows exact non-www handoff and public OP contract as partial native empty',async()=>{
 const io=transport(),provider=getScraperCatalog().find(p=>p.source==='intellectdesignarena'),jobs=await createCatalogScraper(provider).run({fetchImpl:io.fetchImpl,requestIntervalMs:0})
 assert.equal(io.calls.length,24);assert.equal(jobs.length,0);const audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs)
 assert.equal(audit.fullNativeClosingEqual,true);assert.equal(audit.originalModels.opening.documents.length,11);assert.equal(audit.nativeResponse.IsValid,true);assert.deepEqual(audit.nativeRows,[]);assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null)
 assert.equal(inventory.status,'coverage-gap');assert.equal(inventory.listingComplete,false);assert.equal(inventory.reportedTotal,null);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
for(const n of [2,4,5,10,11])test('unknown complete publisher/programme/config bytes hold before listing: '+n,async()=>{
 const io=transport((p,i)=>{if(i===n)p.bodyBase64=Buffer.concat([Buffer.from(p.bodyBase64,'base64'),Buffer.from(' ')]).toString('base64')})
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/profile/);assert.equal(io.calls.length,n)
})
test('same native count with changed closing response cannot establish closing equality',async()=>{
 const io=transport((p,n)=>{if(n===24){const value=JSON.parse(Buffer.from(p.bodyBase64,'base64'));value.Warning=['changed'];p.bodyBase64=Buffer.from(JSON.stringify(value)).toString('base64')}})
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/envelope|closing/);assert.equal(io.calls.length,24)
})
test('real native denial sentinel remains access failure and stops before second cohort',async()=>{
 const io=transport((p,n)=>{if(n===12){const value=JSON.parse(Buffer.from(p.bodyBase64,'base64'));value.IsValid=false;value.ErrorMessage='E001171';value.Data=[];p.bodyBase64=Buffer.from(JSON.stringify(value)).toString('base64')}})
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),e=>e.failureKind==='blocked_or_access_denied'&&e.abortRetries===true);assert.equal(io.calls.length,12)
})
for(const reason of [null,false,Object.freeze({cancel:true})])test('exact opaque caller reason is preserved before current reads: '+JSON.stringify(reason),async()=>{
 const io=transport(),controller=new AbortController();controller.abort(reason)
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0,signal:controller.signal}),e=>e===reason);assert.equal(io.calls.length,0)
})
