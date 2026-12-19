import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {performance} from 'node:perf_hooks'
import {createParadoxPublicScraper} from '../../scraper-support/shared/paradoxPublicInventory.js'
import {compareGeVernovaInventory} from './partialCountComparison20261219.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/native-count-drift-20261219.json.gz',import.meta.url))))
const bounds={now:new Date(fixture.sourceClockTape[0].epoch),maxPages:10,maxJobs:250}
const spin=ms=>{const until=performance.now()+ms;while(performance.now()<until){/* Deliberately block timer delivery. */}}
const replay=()=>{const counts=new Map(),calls=[];return{calls,fetchText:async url=>{calls.push(url);const count=counts.get(url)||0;counts.set(url,count+1);const p=fixture.packets.filter(p=>p.requestUrl===url)[count];assert.ok(p);return Buffer.from(p.bodyBase64,'base64').toString('utf8')}}}
const factory=callback=>createParadoxPublicScraper('gevernova',{partialInventoryComparison:callback})

test('synchronous native comparison cannot outlive source budget and start the next closing read',async()=>{
 const io=replay();let invoked=0
 await assert.rejects(factory((...args)=>{invoked++;spin(1200);return compareGeVernovaInventory(...args)}).run({...bounds,sourceTimeoutMs:1000,fetchText:io.fetchText}),e=>e?.name==='TimeoutError')
 assert.equal(invoked,1);assert.equal(io.calls.length,28)
})

test('source-owned comparison budget includes synchronous caller clock work before first read',async()=>{
 const io=replay()
 await assert.rejects(factory(compareGeVernovaInventory).run({...bounds,sourceTimeoutMs:10,now:()=>{spin(50);return bounds.now},fetchText:io.fetchText}),e=>e?.name==='TimeoutError')
 assert.equal(io.calls.length,0)
})

test('synchronous fetch work expiring the source budget cannot lead to another read',async()=>{
 const io=replay()
 await assert.rejects(factory(compareGeVernovaInventory).run({...bounds,sourceTimeoutMs:10,fetchText:async(...args)=>{spin(50);return io.fetchText(...args)}}),e=>e?.name==='TimeoutError')
 assert.equal(io.calls.length,1)
})

for(const reason of [null,0,false,'opaque caller',Object.freeze({cancel:true})])test('exact caller reason outranks synchronous comparison expiry: '+JSON.stringify(reason),async()=>{
 const io=replay(),controller=new AbortController();let invoked=0
 await assert.rejects(factory(()=>{invoked++;spin(1200);controller.abort(reason);return{kind:'native-total-and-facet-count-drift'}}).run({...bounds,sourceTimeoutMs:1000,signal:controller.signal,fetchText:io.fetchText}),e=>e===reason)
 assert.equal(invoked,1);assert.equal(io.calls.length,28)
})

test('under-budget synchronous comparison preserves all genuine roles and raw partial audit',async()=>{
 const io=replay(),jobs=await factory(compareGeVernovaInventory).run({...bounds,sourceTimeoutMs:10000,fetchText:io.fetchText})
 assert.equal(jobs.length,7);assert.equal(io.calls.length,34);assert.equal(jobs.nativeCollectionEvidence.countDriftEvents.length,7)
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false);assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
})
