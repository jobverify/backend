import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test,{mock} from 'node:test'
import {run} from './script.js'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/publisher-20261208.json.gz',import.meta.url))))
const history=JSON.parse(fs.readFileSync(new URL('./test-data/provider-before-20261208.json',import.meta.url)))
const historical=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-native-20261117.json.gz',import.meta.url))))
mock.method(globalThis,'fetch',async()=>{throw Error('Uncaptured network forbidden in Innspark regressions')})
const provider=()=>getScraperCatalog().find(row=>row.source==='innspark')
function transport(change){
 const calls=[]
 return {calls,fetchImpl:async(url,init)=>{
  calls.push(String(url));assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  assert.equal(calls.length<=28,true,'No extra or generic fallback acquisition')
  const row=structuredClone(fixture.originals[(calls.length-1)%14]);assert.equal(url,row.requestedURL)
  change?.(row,calls.length)
  return Object.defineProperty(new Response(Buffer.from(row.bodyBase64,'base64'),{status:row.status,headers:row.headers}),'url',{value:row.finalURL})
 }}
}
const execute=io=>run({fetchImpl:io.fetchImpl,requestIntervalMs:0})

test('Innspark assembled genuine-body fixture makes no registered current-check claim',()=>{
 assert.equal(fixture.validCurrentCheck,false);assert.equal(fixture.registeredCurrentVacancyRun,false)
 assert.equal(fixture.completeCurrentCohortVerified,false);assert.equal(fixture.originals.length,14)
})
test('Innspark current complete declared cohort closes as four CMS observations plus general intake',async()=>{
 const io=transport(),jobs=await execute(io),audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs)
 assert.deepEqual(jobs,[]);assert.equal(io.calls.length,28);assert.equal(inventory.status,'discovery-only')
 assert.equal(inventory.reportedTotal,null);assert.equal(inventory.indiaFacetCount,null);assert.equal(inventory.listingComplete,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.deepEqual(audit.originalModels.opening,audit.originalModels.closing)
 assert.equal(audit.originalModels.opening.originals.length,14);assert.equal(audit.nativeCmsRecords.length,4);assert.equal(audit.intakeForms.length,1)
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.sourceScopeComplete,false)
 assert.ok(audit.nativeCmsRecords.every(row=>row.country===null&&row.jobDescription===null&&row.postingDate===null&&row.sourceEmployerQualified===false&&row.sourceDetailComplete===false))
 assert.ok(audit.nativeCmsRecords.every(row=>row.nativeListedOn==='2025-05-01T00:00:00.000Z'))
 assert.equal(audit.nativeCmsRecords.filter(row=>row.nativeLink==='https://www.framer.com/careers/').length,3)
 assert.ok(io.calls.every(url=>!url.startsWith('https://www.framer.com/')))
 const observation=readSourceObservationEvidence(jobs,'innspark');assert.equal(observation.observedRecordCount,5)
 assert.equal(observation.observedVacancyCount,0);assert.equal(observation.sourceScopeComplete,false)
})
test('Innspark registered catalog retains the complete current source audit',async()=>{
 const io=transport(),jobs=await createCatalogScraper(provider()).run({fetchImpl:io.fetchImpl,requestIntervalMs:0})
 assert.equal(io.calls.length,28);assert.equal(jobs.nativeCollectionEvidence.nativeCmsRecords.length,4)
 assert.deepEqual(jobs.nativeCollectionEvidence.originalModels.opening,jobs.nativeCollectionEvidence.originalModels.closing)
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('Innspark registry preserves exact prior metadata and holds runtime totals and cleanup',()=>{
 const row=provider();assert.equal(row.authoritativeCurrentPublication,true);assert.equal(row.runtimeVerified,false)
 assert.equal(row.requiresRuntimeVerification,true);assert.equal(row.sourceScopeComplete,false);assert.equal(row.sourceListingComplete,false)
 assert.equal(row.lifecycleCleanupAllowed,false);assert.equal(row.verifiedOn,null)
 assert.equal(row.verifiedPublicJobCount,null);assert.equal(row.verifiedIndiaJobCount,null)
 assert.deepEqual(row.legacyRecruitmentVerification,history)
})
test('Innspark unreviewed root rejects before programme or detail acquisition',async()=>{
 const io=transport((row,n)=>{if(n===2)row.bodyBase64=Buffer.from('<title>Innspark</title><p>Careers</p>').toString('base64')})
 await assert.rejects(execute(io),/profile|reviewed/i);assert.equal(io.calls.length,2)
})
test('Innspark registered unknown root cannot enter generic fallback with global transport',async()=>{
 const io=transport((row,n)=>{if(n===2)row.bodyBase64=Buffer.from('<title>Innspark</title><p>Careers</p>').toString('base64')})
 const stub=mock.method(globalThis,'fetch',io.fetchImpl)
 try{await assert.rejects(createCatalogScraper(provider()).run(),/profile|reviewed/i);assert.equal(io.calls.length,2)}finally{stub.mock.restore()}
})
test('Innspark historical root cannot be mixed into the closing current cohort',async()=>{
 const io=transport((row,n)=>{if(n===16)row.bodyBase64=historical.originals[1].bodyBase64})
 await assert.rejects(execute(io),/profile|closing/i);assert.equal(io.calls.length,16)
})
for(const target of [4,8])test('Innspark whole programme drift rejects at current entity '+target,async()=>{
 const io=transport((row,n)=>{if(n===target)row.bodyBase64=Buffer.concat([Buffer.from(row.bodyBase64,'base64'),Buffer.from('\n// changed')]).toString('base64')})
 await assert.rejects(execute(io),/profile/i);assert.equal(io.calls.length,target)
})
test('Innspark same-count binary criteria mutation fails own detail binding',async()=>{
 const io=transport((row,n)=>{if(n===9){const bytes=Buffer.from(row.bodyBase64,'base64'),at=bytes.indexOf(Buffer.from("We're seeking"));assert.ok(at>0);bytes[at]=90;row.bodyBase64=bytes.toString('base64')}})
 await assert.rejects(execute(io),/description/i);assert.equal(io.calls.length,11)
})
test('Innspark foreign detail CMS identity fails before another detail',async()=>{
 const io=transport((row,n)=>{if(n===11)row.bodyBase64=Buffer.from(Buffer.from(row.bodyBase64,'base64').toString().replaceAll('kPJSJ5vUt','differentID')).toString('base64')})
 await assert.rejects(execute(io),/identity/i);assert.equal(io.calls.length,11)
})
test('Innspark full final detail body drift fails closing even if rendered fields stay equal',async()=>{
 const io=transport((row,n)=>{if(n===28)row.bodyBase64=Buffer.concat([Buffer.from(row.bodyBase64,'base64'),Buffer.from(' ')]).toString('base64')})
 await assert.rejects(execute(io),/closing/i);assert.equal(io.calls.length,28)
})
test('Innspark current programme original MIME remains required',async()=>{
 const io=transport((row,n)=>{if(n===4)row.headers['content-type']='text/html'})
 await assert.rejects(execute(io),/MIME/i);assert.equal(io.calls.length,4)
})
test('Innspark current root selection requires the real declared 308 handoff',async()=>{
 const io=transport((row,n)=>{if(n===1)row.status=200})
 await assert.rejects(execute(io),/308/i);assert.equal(io.calls.length,1)
})
test('Innspark current final synchronous decode preserves caller and source deadline ownership',async()=>{
 for(const mode of ['caller','deadline']){
  let clock=0,decodes=0;const owner=new AbortController(),reason=Object.freeze({owner:'current-final-native-model'}),parse=JSON.parse
  const timer=mock.method(performance,'now',()=>clock),decoder=mock.method(JSON,'parse',(value,...rest)=>{
   const parsed=Reflect.apply(parse,JSON,[value,...rest]);if(typeof value==='string'&&value.includes('"collectionItemId":"iqBzqWOV0"')&&++decodes===2){if(mode==='caller')owner.abort(reason);else clock=10001}return parsed
  })
  const io=transport()
  try{await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0,sourceTimeoutMs:10000,signal:owner.signal}),error=>mode==='caller'?error===reason:error.name==='TimeoutError');assert.equal(io.calls.length,28)}finally{decoder.mock.restore();timer.mock.restore()}
 }
})
