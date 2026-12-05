import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {setTimeout as delay} from 'node:timers/promises'
import {CAREERS_URL,inspectNativeInventory,sha256} from './nativeContract.js'
import {runNativeBrainvire} from './nativeRun.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const packet=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/native-http-20261129.json.gz',import.meta.url))))
const body=Buffer.from(packet.bodyBase64,'base64').toString('utf8'),now=packet.capturedAt
const response=(text=body,{status=200,url=CAREERS_URL,headers={'content-type':'text/html'}}={})=>{
 const value=new Response(text,{status,headers});Object.defineProperty(value,'url',{value:url});return value
}
const settled=operation=>operation.then(value=>({value}),reason=>({reason}))
const nextTurn=()=>new Promise(resolve=>setImmediate(resolve))
const ownedPacket=read=>{
 const stats={opens:0,readerCancels:0,bodyCancels:0,releases:0}
 const reader={read,cancel(){stats.readerCancels++},releaseLock(){stats.releases++}}
 const nativeBody={getReader(){stats.opens++;return reader},cancel(){stats.bodyCancels++}}
 return {stats,reader,nativeBody,response:{status:200,url:CAREERS_URL,headers:new Headers({'content-type':'text/html'}),body:nativeBody}}
}
test.beforeEach(t=>t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected unmocked Brainvire network')}))

test('genuine current frame retains seven country-qualified summaries without claiming a separately captured closing response',()=>{
 assert.equal(Buffer.byteLength(body),packet.bodyBytes);assert.equal(sha256(body),packet.sha256)
 assert.equal(packet.distinctCapturedResponses,1);assert.equal(packet.separateClosingCapture,false)
 const inventory=inspectNativeInventory(body,{now})
 assert.equal(inventory.records.length,7)
 assert.equal(inventory.records.filter(row=>row.countryCode==='IN').length,5)
 assert.equal(inventory.records.filter(row=>row.countryCode&&row.countryCode!=='IN').length,2)
 assert.ok(inventory.records.every(row=>row.sourceDetailComplete===false&&row.lifecycleCleanupAllowed===false))
})
test('offline replay of the single genuine frame twice preserves the unchanged native parser and all coverage holds',async()=>{
 let calls=0
 const jobs=await runNativeBrainvire({now,requestIntervalMs:0,fetchPage:async()=>{calls++;return response()}})
 assert.equal(calls,2);assert.equal(jobs.length,5)
 assert.equal(jobs.nativeInventoryEvidence.observedGlobalRecords,7);assert.equal(jobs.nativeInventoryEvidence.confirmedForeignRecords,2)
 assert.equal(jobs.nativeInventoryEvidence.fullEligibleIndiaRecords,0)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(readInventoryEvidence(jobs).reportedTotal,null)
 assert.ok(jobs.every(row=>row.sourceDetailComplete===false&&row.sourceListingComplete===false&&row.lifecycleCleanupAllowed===false))
})
test('an empty caller-capped result keeps its explicit cleanup hold after the existing full reconciliation',async()=>{
 let calls=0
 const jobs=await runNativeBrainvire({now,maxJobs:0,requestIntervalMs:0,fetchText:async()=>{calls++;return body}})
 assert.equal(calls,2);assert.equal(jobs.length,0);assert.equal(jobs.nativeInventoryEvidence.observedGlobalRecords,7)
 assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('registered caller-capped replay retains all observed native records and coverage holds through catalog mapping',async()=>{
 const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
 const provider=getScraperCatalog().find(row=>row.source==='brainvire');let calls=0
 const jobs=await createCatalogScraper(provider).run({now,maxJobs:0,requestIntervalMs:0,fetchImpl:async()=>{calls++;return response()}})
 assert.equal(calls,2);assert.equal(jobs.length,0)
 assert.ok(jobs.nativeCollectionEvidence,'The registered result must preserve the observed native audit even when no rows are returned')
 assert.equal(jobs.nativeCollectionEvidence.records.length,7)
 assert.equal(jobs.nativeCollectionEvidence.observedGlobalRecords,7)
 assert.equal(jobs.nativeCollectionEvidence.confirmedIndiaRecords,5)
 assert.equal(jobs.nativeCollectionEvidence.confirmedForeignRecords,2)
 assert.equal(jobs.nativeCollectionEvidence.fullEligibleIndiaRecords,0)
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false)
 assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
for(const reason of [null,0])test('pacing preserves exact opaque caller reason '+String(reason),async()=>{
 const controller=new AbortController();let calls=0
 const result=await settled(runNativeBrainvire({now,signal:controller.signal,requestIntervalMs:60000,timeoutMs:180000,
  fetchText:async()=>{calls++;if(calls===1)setImmediate(()=>controller.abort(reason));return body}}))
 assert.equal(calls,1);assert.equal(result.reason,reason)
})
test('pacing preserves the source-owned deadline instead of a timers AbortError wrapper',async()=>{
 let calls=0
 const result=await settled(runNativeBrainvire({now,requestIntervalMs:60000,timeoutMs:100,fetchText:async()=>{calls++;return body}}))
 assert.equal(calls,1);assert.match(result.reason?.message??'',/Brainvire source deadline exceeded/)
 assert.notEqual(result.reason?.code,'ABORT_ERR')
})
test('elapsed source deadline cannot be bypassed by successive microtask-only body callbacks',async()=>{
 let calls=0
 const result=await settled(runNativeBrainvire({now,requestIntervalMs:0,timeoutMs:100,fetchText:async()=>{calls++;return body}}))
 assert.match(result.reason?.message??'',/Brainvire source deadline exceeded/)
 assert.equal(calls,1)
})
test('caller cancellation wins over a simultaneous producer metadata failure',async()=>{
 const controller=new AbortController(),reason={kind:'caller-stopped'},producerError=Error('producer metadata failure')
 const result=await settled(runNativeBrainvire({now,signal:controller.signal,requestIntervalMs:0,fetchPage:async()=>({
  status:200,url:CAREERS_URL,headers:{get(){controller.abort(reason);throw producerError}},text:async()=>body,
 })}))
 assert.equal(result.reason,reason)
})
for(const [label,status,headers,kind] of [
 ['403',403,{},'blocked_or_access_denied'],['429',429,{'retry-after':'21'},'blocked_or_access_denied'],
 ['503 maintenance',503,{},'network_or_timeout'],['202 pending',202,{},'upstream_response_pending'],
 ['200 Cloudflare challenge',200,{'cf-mitigated':'challenge','server':'cloudflare'},'blocked_or_access_denied'],
 ['200 AWS challenge',200,{'x-amzn-waf-action':'challenge'},'blocked_or_access_denied'],
])test('original '+label+' stops before entity/MIME/parser/closing work with typed HTTP evidence',async()=>{
 let calls=0,reads=0
 const result=await settled(runNativeBrainvire({now,requestIntervalMs:0,fetchPage:async()=>{calls++
  return {status,url:CAREERS_URL,headers:new Headers({'content-type':'application/json',...headers}),text:async()=>{reads++;throw Error('Unavailable entity must stay unread')}}
 }}))
 assert.equal(calls,1);assert.equal(reads,0)
 assert.equal(result.reason?.status,status);assert.equal(result.reason?.softFailure,true);assert.equal(result.reason?.failureKind,kind)
 assert.equal(result.reason?.lifecycleCleanupAllowed,false)
})
test('wrong response URL remains hard while explicit challenge metadata and observed status survive',async()=>{
 const result=await settled(runNativeBrainvire({now,requestIntervalMs:0,fetchPage:async()=>response('unavailable',{
  status:503,url:'https://unqualified.example/careers/',headers:{'cf-mitigated':'challenge','content-type':'text/html'},
 })}))
 assert.equal(result.reason?.status,503);assert.equal(result.reason?.softFailure,false)
 assert.equal(result.reason?.failureKind,'parser_or_contract_error');assert.equal(result.reason?.accessChallenge,true)
})
test('plain original header records retain explicit challenge evidence before reading a legacy text entity',async()=>{
 let calls=0,reads=0
 const result=await settled(runNativeBrainvire({now,requestIntervalMs:0,fetchPage:async()=>{calls++;return {
  status:200,url:CAREERS_URL,headers:{'content-type':'text/html','cf-mitigated':'challenge'},
  text:async()=>{reads++;return body},
 }}}))
 assert.equal(result.reason?.status,200);assert.equal(result.reason?.failureKind,'blocked_or_access_denied')
 assert.equal(result.reason?.softFailure,true);assert.equal(calls,1);assert.equal(reads,0)
})
test('caller abort during unread error-entity disposal wins without waiting for non-cooperative cleanup',async()=>{
 const controller=new AbortController();let cancelled=0
 const operation=settled(runNativeBrainvire({now,signal:controller.signal,requestIntervalMs:0,fetchPage:async()=>({
  status:429,url:CAREERS_URL,headers:new Headers({'content-type':'application/json'}),
  body:{cancel(){cancelled++;controller.abort(null);return new Promise(()=>{})}},
  text:async()=>{throw Error('Error entity must remain unread')},
 })}))
 const result=await Promise.race([operation,delay(500).then(()=>({timeout:true}))])
 assert.deepEqual(result,{reason:null});assert.equal(cancelled,1)
})
test('a redirect response is classified without following an unqualified location',async()=>{
 let redirect
 const result=await settled(runNativeBrainvire({now,requestIntervalMs:0,fetchPage:async(_url,init)=>{
  redirect=init.redirect;return response('moved',{status:302,headers:{location:'https://unqualified.example/careers/'}})
 }}))
 assert.equal(redirect,'manual');assert.equal(result.reason?.status,302)
 assert.equal(result.reason?.failureKind,'parser_or_contract_error');assert.equal(result.reason?.softFailure,false)
})
test('the existing three-million-byte policy stops a streaming entity before consuming its remaining20MiB',async()=>{
 const chunk=Buffer.alloc(512*1024,97);let produced=0,cancelled=0
 const stream=new ReadableStream({pull(controller){produced+=chunk.length;controller.enqueue(chunk);if(produced>=20*1024*1024)controller.close()},cancel(){cancelled++}})
 const result=await settled(runNativeBrainvire({now,requestIntervalMs:0,fetchPage:async()=>response(stream)}))
 assert.match(result.reason?.message??'',/oversized|byte budget/)
 assert.equal(cancelled,1);assert.ok(produced<=4*1024*1024,'The source must not consume the rest of an already oversized entity')
})
test('an aborted pending entity is disposed without delaying the exact caller reason',async()=>{
 const controller=new AbortController();let enter,cancelled=0
 const entered=new Promise(resolve=>{enter=resolve})
 const stream=new ReadableStream({pull(){enter();return new Promise(()=>{})},cancel(){cancelled++}},{highWaterMark:0})
 const operation=settled(runNativeBrainvire({now,signal:controller.signal,requestIntervalMs:0,fetchPage:async()=>response(stream)}))
 await entered;controller.abort(null)
 const result=await Promise.race([operation,delay(500).then(()=>({timeout:true}))])
 assert.deepEqual(result,{reason:null});await nextTurn();assert.equal(cancelled,1)
})
test('a late acquired response is disposed while caller cancellation has already settled',async()=>{
 const controller=new AbortController();let enter,release,cancelled=0
 const entered=new Promise(resolve=>{enter=resolve}),pending=new Promise(resolve=>{release=resolve})
 const stream=new ReadableStream({cancel(){cancelled++}},{highWaterMark:0})
 const operation=settled(runNativeBrainvire({now,signal:controller.signal,requestIntervalMs:0,fetchPage:async()=>{enter();await pending;return response(stream)}}))
 await entered;controller.abort(0)
 const result=await Promise.race([operation,delay(500).then(()=>({timeout:true}))])
 release();await nextTurn();await nextTurn()
 assert.deepEqual(result,{reason:0});assert.equal(cancelled,1)
})
test('a pre-aborted caller prevents transport work and preserves its opaque reason',async()=>{
 const controller=new AbortController();controller.abort(null);let calls=0
 const result=await settled(runNativeBrainvire({now,signal:controller.signal,requestIntervalMs:0,fetchPage:async()=>{calls++;return response()}}))
 assert.deepEqual(result,{reason:null});assert.equal(calls,0)
})
test('ownership: streaming failure cancels and releases only the admitted reader',async()=>{
 const failure=Error('controlled original stream failure'),packet=ownedPacket(async()=>{throw failure})
 const result=await settled(runNativeBrainvire({requestIntervalMs:0,fetchImpl:async()=>packet.response}))
 assert.equal(result.reason,failure);await nextTurn()
 assert.deepEqual(packet.stats,{opens:1,readerCancels:1,bodyCancels:0,releases:1})
})
for(const ticks of [1,2,3,4])test('ownership: pending reader cancellation has one owner after microtask boundary '+ticks,async()=>{
 const caller=new AbortController(),reason=Object.freeze({kind:'caller-stopped'});let enter
 const entered=new Promise(resolve=>{enter=resolve}),packet=ownedPacket(()=>{enter();return new Promise(()=>{})})
 const operation=settled(runNativeBrainvire({requestIntervalMs:0,signal:caller.signal,fetchImpl:async()=>packet.response}))
 await entered;for(let index=0;index<ticks;index++)await Promise.resolve();caller.abort(reason)
 assert.deepEqual(await operation,{reason});await nextTurn()
 assert.deepEqual(packet.stats,{opens:1,readerCancels:1,bodyCancels:0,releases:1})
})
test('ownership: the source body deadline cancels only its admitted reader',async()=>{
 const packet=ownedPacket(()=>new Promise(()=>{}))
 const result=await settled(runNativeBrainvire({requestIntervalMs:0,timeoutMs:100,fetchImpl:async()=>packet.response}))
 assert.match(result.reason?.message??'',/Brainvire source deadline exceeded/);await nextTurn()
 assert.deepEqual(packet.stats,{opens:1,readerCancels:1,bodyCancels:0,releases:1})
})
test('ownership: getReader failure disposes the unread body once and keeps the producer reason',async()=>{
 const failure=Error('controlled reader admission failure'),packet=ownedPacket(()=>{throw Error('No reader may be used')})
 packet.nativeBody.getReader=()=>{packet.stats.opens++;throw failure}
 const result=await settled(runNativeBrainvire({requestIntervalMs:0,fetchImpl:async()=>packet.response}))
 assert.equal(result.reason,failure);await nextTurn()
 assert.deepEqual(packet.stats,{opens:1,readerCancels:0,bodyCancels:1,releases:0})
})
test('ownership: synchronous caller abort inside getReader still disposes its late returned reader once',async()=>{
 const caller=new AbortController(),packet=ownedPacket(()=>{throw Error('The aborted reader must remain unread')})
 packet.nativeBody.getReader=()=>{packet.stats.opens++;caller.abort(null);return packet.reader}
 const result=await settled(runNativeBrainvire({requestIntervalMs:0,signal:caller.signal,fetchImpl:async()=>packet.response}))
 assert.deepEqual(result,{reason:null});await nextTurn()
 assert.deepEqual(packet.stats,{opens:1,readerCancels:1,bodyCancels:0,releases:1})
})
test('ownership: abort before stream delegation acquires no reader and disposes the unread body once',async()=>{
 const caller=new AbortController(),packet=ownedPacket(()=>{throw Error('No reader may be used')})
 Object.defineProperty(packet.response,'body',{get(){caller.abort(0);return packet.nativeBody}})
 const result=await settled(runNativeBrainvire({requestIntervalMs:0,signal:caller.signal,fetchImpl:async()=>packet.response}))
 assert.deepEqual(result,{reason:0});await nextTurn()
 assert.deepEqual(packet.stats,{opens:0,readerCancels:0,bodyCancels:1,releases:0})
})
