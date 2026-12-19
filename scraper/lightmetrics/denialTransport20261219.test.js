import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {classifyScraperError} from '../../scraper-support/utils/failureClassification.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-migration-20261219.json.gz',import.meta.url))))
const tick=()=>new Promise(resolve=>setImmediate(resolve))
const spin=ms=>{const until=performance.now()+ms;while(performance.now()<until){/* Deliberate blocked-event-loop deadline control. */}}
function setup(second,options={}){
 const calls=[]
 const promise=run({requestIntervalMs:0,...options,fetchImpl:async(url,init)=>{
  calls.push(url);assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const p=fixture.packets[calls.length-1];assert.ok(p,'No destination after terminal denial');assert.equal(url,p.url)
  if(calls.length===2)return second(url,init)
  return Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),'url',{value:p.responseURL})
 }})
 return{calls,promise}
}
const held=(error,status)=>{
 assert.equal(error.status,status);assert.equal(error.httpStatus,status)
 assert.equal(error.requestedUrl,'https://lightmetrics.ai/');assert.equal(error.responseUrl,'https://lightmetrics.ai/')
 assert.equal(error.abortRetries,true);assert.equal(error.sourceScopeComplete,false);assert.equal(error.lifecycleCleanupAllowed,false)
 assert.equal(classifyScraperError(error).failureKind,'blocked_or_access_denied')
 const p=error.sourceAudit.originalResponses.at(-1)
 assert.equal(p.status,status);assert.equal(p.bodyRead,false);assert.equal(p.bodyBase64,null);assert.equal(p.bytes,null);assert.equal(p.sha256,null)
 return true
}
for(const status of [401,403,429])for(const mode of ['resolved','never-settles','rejects','throws'])test('intermediate HTTP'+status+' precedes body acquisition and '+mode+' disposal',async()=>{
 let acquired=0,cancelled=0
 const io=setup(url=>({status,url,headers:new Headers({'retry-after':'60'}),body:{getReader(){acquired++;throw Error('Denied body cannot be read')},cancel(){cancelled++;if(mode==='never-settles')return new Promise(()=>{});if(mode==='rejects')return Promise.reject(Error('cleanup rejection'));if(mode==='throws')throw Error('cleanup exception')}}}))
 await assert.rejects(io.promise,error=>held(error,status));await tick()
 assert.equal(io.calls.length,2);assert.equal(acquired,0);assert.equal(cancelled,1)
})
test('observed denial survives blocked-event-loop cleanup crossing the source deadline',async()=>{
 let cancelled=0
 const io=setup(url=>({status:403,url,headers:new Headers(),body:{getReader(){assert.fail('No denial reader')},cancel(){cancelled++;spin(45);return Promise.reject(Error('late cleanup rejection'))}}}),{sourceDeadlineMs:30})
 await assert.rejects(io.promise,error=>held(error,403));await tick();assert.equal(cancelled,1)
})
for(const stage of ['before','await-fetch','status','cancel','cancel-thenable'])test('exact frozen caller reason wins at '+stage,async()=>{
 const controller=new AbortController(),reason=Object.freeze({stage});let cancelled=0,acquired=0,resolveFetch
 if(stage==='before')controller.abort(reason)
 const io=setup(async url=>{
  if(stage==='await-fetch')return new Promise(resolve=>{resolveFetch=resolve})
  return{get status(){if(stage==='status')controller.abort(reason);return 403},url,headers:new Headers(),body:{getReader(){acquired++;throw Error('No denial reader')},cancel(){cancelled++;if(stage==='cancel')controller.abort(reason);if(stage==='cancel-thenable')return{then(resolve){controller.abort(reason);resolve()}}}}}
 },{signal:controller.signal})
 if(stage==='await-fetch'){
  while(!resolveFetch)await tick();controller.abort(reason)
  await assert.rejects(io.promise,error=>error===reason)
  resolveFetch({status:403,url:'https://lightmetrics.ai/',headers:new Headers(),body:{getReader(){acquired++;throw Error('No late body reader')},cancel(){cancelled++;return Promise.reject(Error('late rejected cancellation'))}}})
  await tick();await tick()
 }else await assert.rejects(io.promise,error=>error===reason)
 await tick();assert.equal(acquired,0);assert.equal(cancelled,stage==='before'?0:1)
 assert.equal(io.calls.length,stage==='before'?0:2)
})
test('source timeout already settled before late denial keeps timeout and disposes late body once',async()=>{
 let resolveFetch,cancelled=0,acquired=0
 const io=setup(()=>new Promise(resolve=>{resolveFetch=resolve}),{sourceDeadlineMs:25})
 await assert.rejects(io.promise,error=>{assert.equal(error.status,undefined);assert.match(error.message,/deadline|timeout|aborted/i);return true})
 assert.ok(resolveFetch)
 resolveFetch({status:429,url:'https://lightmetrics.ai/',headers:new Headers(),body:{getReader(){acquired++;throw Error('No late denial read')},cancel(){cancelled++;return Promise.reject(Error('late disposal rejection'))}}})
 await tick();await tick();assert.equal(acquired,0);assert.equal(cancelled,1);assert.equal(io.calls.length,2)
})
test('monotonic source expiry before headers wins when synchronous fetch blocks timers',async()=>{
 let cancelled=0,acquired=0
 const io=setup(url=>{spin(45);return{status:403,url,headers:new Headers(),body:{getReader(){acquired++;throw Error('No expired reader')},cancel(){cancelled++}}}},{sourceDeadlineMs:30})
 await assert.rejects(io.promise,error=>{assert.equal(error.status,undefined);assert.match(error.message,/deadline|timeout|aborted/i);return true})
 assert.equal(acquired,0);assert.equal(cancelled,1)
})
test('monotonic request expiry before headers survives starved per-request timer',async()=>{
 const descriptor=Object.getOwnPropertyDescriptor(globalThis,'performance');let now=0,cancelled=0,acquired=0
 Object.defineProperty(globalThis,'performance',{configurable:true,value:{now:()=>now}})
 try{
  const io=setup(url=>{now=15001;return{status:403,url,headers:new Headers(),body:{getReader(){acquired++;throw Error('No expired reader')},cancel(){cancelled++}}}},{sourceDeadlineMs:85000})
  await assert.rejects(io.promise,error=>{assert.equal(error.status,undefined);assert.match(error.message,/deadline|timeout|aborted/i);return true})
  assert.equal(acquired,0);assert.equal(cancelled,1)
 }finally{Object.defineProperty(globalThis,'performance',descriptor)}
})
test('caller cancellation during an admitted body retains its exact reason and one reader disposal',async()=>{
 const controller=new AbortController(),reason=Object.freeze({stage:'admitted-body'});let cancelled=0,reads=0
 const p=fixture.packets[1]
 const io=setup(url=>({status:p.status,url,headers:new Headers(p.headers),body:{getReader(){return{read(){reads++;controller.abort(reason);return new Promise(()=>{})},cancel(){cancelled++;return Promise.reject(Error('owned reader cancellation rejection'))},releaseLock(){}}}}}),{signal:controller.signal})
 await assert.rejects(io.promise,error=>error===reason);await tick();assert.equal(reads,1);assert.equal(cancelled,1)
})
