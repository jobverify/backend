import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runCurrentDialpad} from './currentNative20261113.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-discovery-20261219.json.gz',import.meta.url)))),home=fixture.packets[0]
for(const mode of ['fulfilled','rejected'])test('Dialpad source deadline owns synchronously late '+mode+' fetch',async t=>{
 let clock=0,reads=0;t.mock.method(performance,'now',()=>clock)
 await assert.rejects(runCurrentDialpad({fetchImpl:()=>{reads++;clock=240001;if(mode==='rejected')throw Error('late fetch');return Object.defineProperty(new Response(Buffer.from(home.bodyBase64,'base64'),{headers:home.headers}),'url',{value:home.finalUrl})}}),e=>e.name==='TimeoutError');assert.equal(reads,1)
})
test('Dialpad synchronously late caller abort preserves exact opaque reason',async t=>{
 let clock=0;const c=new AbortController(),reason={cancel:'dialpad'};t.mock.method(performance,'now',()=>clock)
 await assert.rejects(runCurrentDialpad({signal:c.signal,fetchImpl:()=>{clock=240001;c.abort(reason);throw Error('late transport')}}),e=>e===reason)
})
test('Dialpad pre-aborted caller causes no public read',async()=>{const c=new AbortController(),reason={cancel:'preabort'};c.abort(reason);let reads=0;await assert.rejects(runCurrentDialpad({signal:c.signal,fetchImpl:()=>{reads++}}),e=>e===reason);assert.equal(reads,0)})
test('Dialpad public denial is terminal and its response is disposed',async()=>{let reads=0,cancels=0;await assert.rejects(runCurrentDialpad({fetchImpl:()=>{reads++;return{status:403,url:home.finalUrl,body:{cancel:async()=>{cancels++}}}}}),e=>e.status===403);assert.equal(reads,1);assert.equal(cancels,1)})
test('Dialpad request timer bounds noncooperative transport independently of source timer',async t=>{
 const timers=[];t.mock.method(AbortSignal,'timeout',()=>{const c=new AbortController();timers.push(c);return c.signal})
 const pending=runCurrentDialpad({fetchImpl:()=>new Promise(()=>{})});pending.catch(()=>{});const reason=new DOMException('Request expired','TimeoutError');timers[1].abort(reason)
 let timer;try{assert.equal(await Promise.race([pending.then(()=>null,e=>e),new Promise(resolve=>{timer=setTimeout(()=>resolve('unbounded'),50)})]),reason)}finally{clearTimeout(timer)}
})
for(const status of [401,403,429])test('Dialpad caller cancellation during denial cleanup retains exact reason '+status,async()=>{
 const c=new AbortController(),reason=Object.freeze({cancel:'original-dialpad-caller'});let reads=0,cancels=0
 await assert.rejects(runCurrentDialpad({signal:c.signal,fetchImpl:()=>{reads++;return{status,url:home.finalUrl,body:{cancel:async()=>{cancels++;c.abort(reason)}}}}}),e=>e===reason)
 assert.equal(reads,1);assert.equal(cancels,1)
})
