import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {runCurrentZoopNative} from './currentNative20261129.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-inputs/current-native-20261129.json.gz',import.meta.url))))
const packets=new Map(fixture.packets.map(packet=>[packet.url,packet]))
const transport=()=>{
 const calls=[]
 return {calls,fetchImpl:async(url,init)=>{
  const packet=packets.get(url);assert.ok(packet,url);assert.equal(init.method,'GET');calls.push(url)
  return Object.defineProperty(new Response(Buffer.from(packet.bodyBase64,'base64'),{status:packet.status,headers:packet.headers}),'url',{value:packet.finalUrl})
 }}
}
test.beforeEach(t=>t.mock.method(globalThis,'fetch',async()=>{throw Error('Current cancellation tests prohibit unmocked HTTP')}))

test('caller-zero cap keeps inventory unobserved and does not attach measured vacancy counts',async()=>{
 const reader=transport(),jobs=await runCurrentZoopNative({maxJobs:0,fetchImpl:reader.fetchImpl})
 assert.equal(reader.calls.length,0);assert.equal(jobs.nativeCollectionEvidence.observedRecordCount,null)
 assert.equal(jobs.nativeCollectionEvidence.observedVacancyCount,null);assert.equal(jobs.nativeCollectionEvidence.observedGlobalRecords,null)
 assert.equal(jobs.nativeCollectionEvidence.nativeInventoryPaired,false);assert.equal(readSourceObservationEvidence(jobs,'zoopplusindia'),null)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.match(readInventoryEvidence(jobs).reason,/no-public-reads/)
})

test('caller abort settles independently of a pending audit callback and preserves null',async()=>{
 const reader=transport(),controller=new AbortController();let entered,release,state='pending'
 const began=new Promise(resolve=>{entered=resolve})
 const pending=runCurrentZoopNative({fetchImpl:reader.fetchImpl,now:()=>fixture.capturedAt,signal:controller.signal,onAudit:()=>{entered();return new Promise(resolve=>{release=resolve})}})
  .then(()=>{state='resolved'},error=>{assert.equal(error,null);state='caller-rejected'})
 await began;controller.abort(null);await new Promise(resolve=>setImmediate(resolve))
 const beforeRelease=state;release();await pending
 assert.equal(beforeRelease,'caller-rejected');assert.equal(reader.calls.length,46)
})

test('reader-owned source deadline settles independently of a pending audit callback',async()=>{
 const reader=transport(),sourceTimeoutMs=30000,started=performance.now();let entered,release,state='pending',failure
 const began=new Promise(resolve=>{entered=resolve})
 const pending=runCurrentZoopNative({fetchImpl:reader.fetchImpl,now:()=>fixture.capturedAt,sourceTimeoutMs,onAudit:()=>{entered();return new Promise(resolve=>{release=resolve})}})
  .then(()=>{state='resolved'},error=>{failure=error;state='source-rejected'})
 await began
 await new Promise(resolve=>setTimeout(resolve,Math.max(0,sourceTimeoutMs-(performance.now()-started))+100))
 const beforeRelease=state;release();await pending
 assert.equal(beforeRelease,'source-rejected');assert.equal(failure.name,'TimeoutError');assert.match(failure.message,/source deadline exceeded/)
 assert.equal(reader.calls.length,46)
})
