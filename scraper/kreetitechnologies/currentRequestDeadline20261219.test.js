import test from 'node:test'
import assert from 'node:assert/strict'
import {originals,responseFor} from './currentTestSupport20261219.js'
globalThis.fetch=async()=>{throw Error('Deadline correction network forbidden')}
const {run}=await import('./script.js')
const opts={requestIntervalMs:0,sourceTimeoutMs:1500,requestTimeoutMs:120,now:()=> '2026-12-19T00:00:00Z'}
test('first pending wait receives only remaining absolute request budget after synchronous fetch work',async t=>{
 let clock=0,reads=0;const timers=[],realSetTimeout=globalThis.setTimeout,controller=new AbortController(),reason=Object.freeze({finished:'timer-observation'})
 t.mock.method(performance,'now',()=>clock)
 t.mock.method(globalThis,'setTimeout',(callback,delay,...args)=>{timers.push({at:clock,delay});return realSetTimeout(callback,delay,...args)})
 const running=run({...opts,signal:controller.signal,fetchImpl:()=>{reads++;clock=90;return new Promise(()=>{})}})
 try{await Promise.resolve();await Promise.resolve();assert.equal(reads,1);const timer=timers.find(item=>item.at===90);assert(timer);assert(timer.delay<=30,'remaining first-request timer must be <=30ms; got '+timer.delay)}
 finally{controller.abort(reason);await assert.rejects(running,error=>error===reason)}
})
test('real pending first request includes synchronous work in its120ms budget',async()=>{
 let reads=0;const started=performance.now()
 const error=await run({...opts,fetchImpl:()=>{reads++;const until=performance.now()+90;while(performance.now()<until){/* Reproduce synchronous caller work without scheduling a timer. */}return new Promise(()=>{})}}).then(()=>assert.fail('must expire'),e=>e)
 const elapsed=performance.now()-started;assert.equal(error.name,'TimeoutError');assert.equal(reads,1);assert(elapsed<195,'original absolute120ms deadline exceeded: '+elapsed)
})
for(const spent of [0,1,40,90,119])test('monotonic first transfer retains only unspent budget: '+spent,async t=>{
 let clock=0;const timers=[],realSetTimeout=globalThis.setTimeout,controller=new AbortController()
 t.mock.method(performance,'now',()=>clock);t.mock.method(globalThis,'setTimeout',(fn,ms,...args)=>{timers.push({at:clock,ms});return realSetTimeout(fn,ms,...args)})
 const running=run({...opts,signal:controller.signal,fetchImpl:()=>{clock=spent;return new Promise(()=>{})}})
 try{await Promise.resolve();await Promise.resolve();assert.equal(timers[1].at,spent);assert.equal(timers[1].ms,120-spent)}
 finally{controller.abort(0);await assert.rejects(running,e=>e===0)}
})
test('synchronous thenable getter work is included before pending transfer',async t=>{
 let clock=0;const timers=[],realSetTimeout=globalThis.setTimeout,caller=new AbortController()
 t.mock.method(performance,'now',()=>clock);t.mock.method(globalThis,'setTimeout',(fn,ms,...args)=>{timers.push({at:clock,ms});return realSetTimeout(fn,ms,...args)})
 const running=run({...opts,signal:caller.signal,fetchImpl:()=>{clock=40;return {get then(){clock=90;return()=>{}}}}})
 try{await Promise.resolve();await Promise.resolve();assert.equal(timers[1].at,90);assert.equal(timers[1].ms,30)}finally{caller.abort(null);await assert.rejects(running,e=>e===null)}
})
for(const spent of [120,150])test('already-expired synchronous first response never reaches a body reader: '+spent,async t=>{
 let clock=0,cancel=0,bodyReads=0;const headers=new Headers({'content-type':'text/html'})
 t.mock.method(performance,'now',()=>clock)
 const error=await run({...opts,fetchImpl:()=>{clock=spent;return {status:200,url:originals[0].url,headers,body:{getReader(){bodyReads++;assert.fail('expired body')},cancel(){cancel++;return Promise.resolve()}}}}}).then(()=>assert.fail('expired request succeeded'),e=>e)
 assert.equal(error.name,'TimeoutError');await new Promise(setImmediate);assert.equal(cancel,1);assert.equal(bodyReads,0)
})
test('absolute request budget is checked after UTF8 decode, independently of source budget',async t=>{
 let clock=0,reads=0;const decode=TextDecoder.prototype.decode
 t.mock.method(performance,'now',()=>clock);t.mock.method(TextDecoder.prototype,'decode',function(...args){const text=Reflect.apply(decode,this,args);clock=150;return text})
 const error=await run({...opts,fetchImpl:async()=>{reads++;return responseFor(originals[0])}}).then(()=>assert.fail('decode exceeded request budget'),e=>e)
 assert.equal(error.name,'TimeoutError');assert.equal(reads,1)
})
for(const reason of [null,0,false,Object.freeze({opaque:'caller'})])test('pending first transfer retains exact caller reason after synchronous work: '+String(reason),async t=>{
 let clock=0,reads=0;const caller=new AbortController();t.mock.method(performance,'now',()=>clock)
 const pending=run({...opts,signal:caller.signal,fetchImpl:()=>{reads++;clock=90;return new Promise(()=>{})}})
 await Promise.resolve();caller.abort(reason);await assert.rejects(pending,e=>e===reason);assert.equal(reads,1)
})
test('request option getter time remains covered by earliest source clock',async t=>{
 let clock=0,reads=0;t.mock.method(performance,'now',()=>clock)
 await assert.rejects(run({...opts,sourceTimeoutMs:100,get requestTimeoutMs(){clock=150;return 120},fetchImpl:()=>{reads++}}),e=>e.name==='TimeoutError');assert.equal(reads,0)
})
test('a timely current original still succeeds without granting cleanup',async()=>{
 const {capturedTransport}=await import('./currentTestSupport20261219.js'),transport=capturedTransport()
 const jobs=await run({...opts,requestTimeoutMs:15000,fetchImpl:transport.fetchImpl})
 assert.equal(transport.calls.length,20);assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,false);assert.equal(jobs.nativeCollectionEvidence.observations.length,3)
})
test('default global transport getter work counts against the first request budget',async t=>{
 let clock=0,reads=0;const timers=[],realSetTimeout=globalThis.setTimeout,descriptor=Object.getOwnPropertyDescriptor(globalThis,'fetch'),caller=new AbortController()
 t.mock.method(performance,'now',()=>clock);t.mock.method(globalThis,'setTimeout',(fn,ms,...args)=>{timers.push({at:clock,ms});return realSetTimeout(fn,ms,...args)})
 Object.defineProperty(globalThis,'fetch',{configurable:true,get(){clock=90;return()=>{reads++;return new Promise(()=>{})}}})
 const running=run({...opts,signal:caller.signal})
 try{await Promise.resolve();await Promise.resolve();assert.equal(reads,1);assert.equal(timers[1].at,90);assert.equal(timers[1].ms,30)}
 finally{caller.abort(false);await assert.rejects(running,e=>e===false);Object.defineProperty(globalThis,'fetch',descriptor)}
})
