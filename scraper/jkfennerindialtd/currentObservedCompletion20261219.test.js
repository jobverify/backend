import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {runCurrentObservedJkFenner} from './currentObserved20261219.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-discovery-20261219.json.gz',import.meta.url))))
function transport(after){let reads=0;return{get reads(){return reads},fetchImpl:async(url,init)=>{reads++;after?.(reads,init);const p=fixture.packets.find(p=>p.url===url&&p.request.method===init.method);assert.ok(p);return Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})}}}
const opaque=Object.freeze(Object.defineProperty({marker:'opaque'},'code',{get(){throw Error('Reason inspected')}}))
for(const reason of[null,0,opaque])for(const [mode,invoke]of[['public',run],['direct',runCurrentObservedJkFenner]])test(`${mode} caller wins option getter failure ${reason===opaque?'opaque':String(reason)}`,async()=>{
 const caller=new AbortController(),io=transport();const options={signal:caller.signal,fetchImpl:io.fetchImpl,get maxJobs(){caller.abort(reason);throw Error('getter failure must lose')}}
 await assert.rejects(invoke(options),e=>e===reason);assert.equal(io.reads,0)
})
for(const reason of[null,0,opaque])test('natural owned cleanup retains exact caller reason '+(reason===opaque?'opaque':String(reason)),async()=>{
 const caller=new AbortController(),io=transport((read,init)=>{if(read===26)init.signal.addEventListener('abort',()=>caller.abort(reason),{once:true})})
 await assert.rejects(run({signal:caller.signal,fetchImpl:io.fetchImpl,requestIntervalMs:0}),e=>e===reason);assert.equal(io.reads,26)
})
test('final audit attachment remains inside absolute source deadline',async()=>{
 const original=Object.defineProperty,oldNow=performance.now;let tick=0
 Object.defineProperty(performance,'now',{value:()=>tick,configurable:true})
 Object.defineProperty=function(target,key,descriptor){const result=original(target,key,descriptor);if(Array.isArray(target)&&key==='nativeCollectionEvidence'&&descriptor.value?.source==='jkfennerindialtd')tick=1001;return result}
 try{const io=transport();await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0,sourceTimeoutMs:1000}),e=>e.name==='TimeoutError');assert.equal(io.reads,26)}finally{Object.defineProperty=original;Object.defineProperty(performance,'now',{value:oldNow,configurable:true})}
})
test('zero cap still observes both opening and closing native models',async()=>{
 const io=transport(),jobs=await run({fetchImpl:io.fetchImpl,maxJobs:0,requestIntervalMs:0});assert.equal(io.reads,26);assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.observedVacancyCount,2)
})
test('hidden current carrier never qualifies visibility or any job',async()=>{
 const io=transport(),underlying=io.fetchImpl;io.fetchImpl=async(url,init)=>{const p=await underlying(url,init);if(url!=='https://jkfenner.com/about-us/careers')return p;return Object.defineProperty(new Response((await p.text()).replace('<iframe src="https://zingnext.zinghr.com/','<iframe hidden="" src="https://zingnext.zinghr.com/'),{headers:p.headers}),'url',{value:url})}
 const jobs=await run({fetchImpl:io.fetchImpl,requestIntervalMs:0});assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.corporateNativeHandoffVisibilityQualified,false);assert.equal(jobs.nativeCollectionEvidence.fullCriteriaQualified,false)
})
test('late rejected audit callback cannot outrun the source deadline',async()=>{
 const oldNow=performance.now;let tick=0;Object.defineProperty(performance,'now',{value:()=>tick,configurable:true})
 try{const io=transport();await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0,sourceTimeoutMs:1000,onAudit(){tick=1001;throw Error('late observer failure')}}),e=>e.name==='TimeoutError')}finally{Object.defineProperty(performance,'now',{value:oldNow,configurable:true})}
})
