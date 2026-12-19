import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import test,{mock} from 'node:test'
import {run} from './script.js'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url))))
const response=p=>Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
// The original source ignores fetchImpl. Its fallback receives genuine captured
// bodies offline, exposing the original homepage drift without any network.
mock.method(globalThis,'fetch',async url=>{const p=fixture.originals.find(r=>r.url===String(url));assert.ok(p,'Uncaptured network forbidden');return response(p)})
function transport(change){
 const calls=[]
 return {calls,fetchImpl:async(url,init)=>{
  calls.push(url);assert.ok(calls.length<=14);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
  const p=structuredClone(fixture.originals[(calls.length-1)%7]);assert.equal(url,p.url);change?.(p,calls.length)
  return response(p)
 }}
}
const execute=io=>run({fetchImpl:io.fetchImpl,requestIntervalMs:0})
test('Intellectyx current genuine fixture does not claim a same-run closing acquisition',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.originals.length,7);assert.equal(fixture.assembledFromSeparatePhysicalAcquisitions,true)
 for(const key of ['validCurrentCheck','registeredCurrentVacancyRun','completeCurrentCohortVerified','publisherProgramsExecuted'])assert.equal(fixture[key],false)
})
test('Intellectyx current registered pages retain general resume intake without inventing vacancies',async()=>{
 const io=transport(),provider=getScraperCatalog().find(p=>p.source==='intellectyx'),jobs=await createCatalogScraper(provider).run({fetchImpl:io.fetchImpl,requestIntervalMs:0})
 const audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs),observation=readSourceObservationEvidence(jobs,'intellectyx')
 assert.equal(io.calls.length,14);assert.deepEqual(jobs,[]);assert.equal(audit.intakeForms.length,1)
 assert.equal(audit.intakeForms[0].recipient,'recruitment@intellectyx.com');assert.equal(audit.intakeForms[0].actualVacancyIdentityQualified,false)
 assert.deepEqual(audit.originalModels.opening,audit.originalModels.closing);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
 assert.equal(inventory.status,'discovery-only');assert.equal(inventory.listingComplete,false);assert.equal(inventory.reportedTotal,null)
 assert.equal(observation.observedRecordCount,1);assert.equal(observation.observedVacancyCount,0);assert.equal(observation.sourceScopeComplete,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
for(const target of [1,2,3,7])test('Intellectyx unreviewed full publisher/style/programme holds at read '+target,async()=>{
 const io=transport((p,n)=>{if(n===target)p.bodyBase64=Buffer.concat([Buffer.from(p.bodyBase64,'base64'),Buffer.from('\n/* changed */')]).toString('base64')})
 await assert.rejects(execute(io),/profile/);assert.equal(io.calls.length,target)
})
test('Intellectyx full closing context cannot change at the same record count',async()=>{
 const io=transport((p,n)=>{if(n===14)p.bodyBase64=Buffer.concat([Buffer.from(p.bodyBase64,'base64'),Buffer.from(' ')]).toString('base64')})
 await assert.rejects(execute(io),/profile|closing/);assert.equal(io.calls.length,14)
})
test('Intellectyx current source preserves exact caller cancellation before any read',async()=>{
 const c=new AbortController(),reason=Object.freeze({owner:'intellectyx-caller'}),io=transport();c.abort(reason)
 await assert.rejects(run({fetchImpl:io.fetchImpl,signal:c.signal,requestIntervalMs:0}),e=>e===reason);assert.equal(io.calls.length,0)
})
for(const status of [401,403,429])test('Intellectyx current physical '+status+' stops before entity reading and retries',async()=>{
 let calls=0,bodyReads=0,cancels=0
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async url=>{
  calls++;return {status,url,headers:new Headers({'content-type':'text/html'}),body:{getReader(){bodyReads++;throw Error('Denied body must not be read')},cancel(){cancels++;return Promise.resolve()}}}
 }}),e=>e.httpStatus===status&&e.failureKind==='blocked_or_access_denied')
 assert.equal(calls,1);assert.equal(bodyReads,0);assert.equal(cancels,1)
})
test('Intellectyx current response identity must match the exact requested publisher',async()=>{
 const io=transport(p=>{p.finalUrl='https://example.org/careers/'})
 await assert.rejects(execute(io),e=>e.failureKind==='parser_or_contract_error'&&e.responseUrl==='https://example.org/careers/')
 assert.equal(io.calls.length,1)
})
test('Intellectyx current stylesheet requires its original declared CSS MIME',async()=>{
 const io=transport((p,n)=>{if(n===3)p.headers['content-type']='text/html'})
 await assert.rejects(execute(io),/MIME/);assert.equal(io.calls.length,3)
})
test('Intellectyx current options cannot mix a legacy body callback into strict transport',async()=>{
 let callbacks=0;const io=transport()
 await assert.rejects(run({fetchImpl:io.fetchImpl,fetchPage:()=>{callbacks++}}),/unsupported metadata-free/)
 assert.equal(callbacks,0);assert.equal(io.calls.length,0)
})
test('Intellectyx source deadline owns a pending transport without a retry',async()=>{
 let calls=0
 await assert.rejects(run({fetchImpl:()=>{calls++;return new Promise(()=>{})},requestIntervalMs:0,requestTimeoutMs:15,sourceTimeoutMs:100}),e=>e.name==='TimeoutError')
 assert.equal(calls,1)
})
for(const mode of ['caller','deadline'])test('Intellectyx final synchronous body decode preserves '+mode+' ownership',async()=>{
 let clock=0,lastDecodes=0;const controller=new AbortController(),reason=Object.freeze({owner:'intellectyx-final-body'}),decode=TextDecoder.prototype.decode
 const lastBody=Buffer.from(fixture.originals.at(-1).bodyBase64,'base64').toString(),timer=mock.method(performance,'now',()=>clock)
 const decoder=mock.method(TextDecoder.prototype,'decode',function(...args){const text=Reflect.apply(decode,this,args);if(text===lastBody&&++lastDecodes===2){if(mode==='caller')controller.abort(reason);else clock=10001}return text})
 const io=transport()
 try{await assert.rejects(run({fetchImpl:io.fetchImpl,signal:controller.signal,requestIntervalMs:0,sourceTimeoutMs:10000}),e=>mode==='caller'?e===reason:e.name==='TimeoutError');assert.equal(io.calls.length,14)}finally{decoder.mock.restore();timer.mock.restore()}
})
