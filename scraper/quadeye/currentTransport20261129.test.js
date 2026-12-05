import assert from 'node:assert/strict'
import test from 'node:test'
import {setTimeout as delay} from 'node:timers/promises'
import {currentQuadeyeTransport} from './currentTransport20261117.js'

const URL='https://www.quadeye.com/jobs'
const packet=body=>{const response=new Response(body,{headers:{'content-type':'text/html'}});Object.defineProperty(response,'url',{value:URL});return response}
const settled=operation=>operation.then(value=>({value}),reason=>({reason}))
const turn=()=>new Promise(resolve=>setImmediate(resolve))
test.beforeEach(t=>t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected unmocked Quadeye transport network')}))

for(const reason of [null,0])test('Quadeye pacing preserves the exact opaque caller reason '+String(reason),async()=>{
 const caller=new AbortController(),io=currentQuadeyeTransport({allowedURL:url=>url===URL,signal:caller.signal,requestIntervalMs:60000,fetchImpl:async()=>packet('native')})
 try{
  await io.read(URL)
  const operation=settled(io.read(URL));setImmediate(()=>caller.abort(reason))
  assert.deepEqual(await operation,{reason})
 }finally{io.close()}
})
test('Quadeye elapsed source deadline cannot be bypassed by a synchronous producer followed only by microtasks',async()=>{
 const io=currentQuadeyeTransport({allowedURL:url=>url===URL,requestIntervalMs:0,timeoutMs:100,fetchImpl:async()=>{
  const end=performance.now()+150;while(performance.now()<end){}
  return packet('native')
 }})
 try{const result=await settled(io.read(URL));assert.match(result.reason?.message??'',/Quadeye current source deadline exceeded/)}finally{io.close()}
})
test('Quadeye unread429 cleanup has one owner and retains the original typed status',async()=>{
 let bodyCancels=0,bodyReads=0
 const io=currentQuadeyeTransport({allowedURL:url=>url===URL,requestIntervalMs:0,fetchImpl:async()=>({
  status:429,url:URL,headers:new Headers({'content-type':'application/json'}),
  body:{getReader(){bodyReads++;throw Error('Unread challenge entity')},cancel(){bodyCancels++}},
 })})
 try{
  const result=await settled(io.read(URL));await turn()
  assert.equal(result.reason?.status,429);assert.equal(result.reason?.failureKind,'blocked_or_access_denied')
  assert.equal(bodyReads,0);assert.equal(bodyCancels,1)
 }finally{io.close()}
})
test('Quadeye caller abort during unread429 cleanup settles immediately with one body cancellation',async()=>{
 const caller=new AbortController();let bodyCancels=0
 const io=currentQuadeyeTransport({allowedURL:url=>url===URL,signal:caller.signal,requestIntervalMs:0,fetchImpl:async()=>({
  status:429,url:URL,headers:new Headers({'content-type':'application/json'}),
  body:{cancel(){bodyCancels++;caller.abort(null);return new Promise(()=>{})}},
 })})
 try{
  const result=await Promise.race([settled(io.read(URL)),delay(500).then(()=>({timeout:true}))])
  assert.deepEqual(result,{reason:null});await turn();assert.equal(bodyCancels,1)
 }finally{io.close()}
})
test('Quadeye source body deadline settles without waiting for non-cooperative reader cleanup',async()=>{
 let readerCancels=0,releases=0,bodyCancels=0
 const io=currentQuadeyeTransport({allowedURL:url=>url===URL,requestIntervalMs:0,timeoutMs:100,fetchImpl:async()=>({
  status:200,url:URL,headers:new Headers({'content-type':'text/html'}),body:{
   getReader(){return {read:()=>new Promise(()=>{}),cancel(){readerCancels++;return new Promise(()=>{})},releaseLock(){releases++}}},
   cancel(){bodyCancels++},
  },
 })})
 try{
  const result=await Promise.race([settled(io.read(URL)),delay(500).then(()=>({timeout:true}))])
  assert.match(result.reason?.message??'',/Quadeye current source deadline exceeded/)
  assert.equal(readerCancels,1);assert.equal(bodyCancels,0)
  await delay(1100);assert.equal(releases,1)
 }finally{io.close()}
})
test('Quadeye stream failure cancels and releases only the admitted reader',async()=>{
 const failure=Error('controlled stream failure');let readerCancels=0,releases=0,bodyCancels=0
 const io=currentQuadeyeTransport({allowedURL:url=>url===URL,requestIntervalMs:0,fetchImpl:async()=>({
  status:200,url:URL,headers:new Headers({'content-type':'text/html'}),body:{
   getReader(){return {async read(){throw failure},cancel(){readerCancels++},releaseLock(){releases++}}},cancel(){bodyCancels++},
  },
 })})
 try{assert.deepEqual(await settled(io.read(URL)),{reason:failure});assert.equal(readerCancels,1);assert.equal(releases,1);assert.equal(bodyCancels,0)}finally{io.close()}
})
test('Quadeye failed reader admission disposes its unread body once',async()=>{
 const failure=Error('controlled reader admission failure');let bodyCancels=0
 const io=currentQuadeyeTransport({allowedURL:url=>url===URL,requestIntervalMs:0,fetchImpl:async()=>({
  status:200,url:URL,headers:new Headers({'content-type':'text/html'}),body:{getReader(){throw failure},cancel(){bodyCancels++}},
 })})
 try{assert.deepEqual(await settled(io.read(URL)),{reason:failure});assert.equal(bodyCancels,1)}finally{io.close()}
})
test('Quadeye late acquired response is disposed after the caller already settled',async()=>{
 const caller=new AbortController();let enter,release,bodyCancels=0
 const entered=new Promise(resolve=>{enter=resolve}),pending=new Promise(resolve=>{release=resolve})
 const io=currentQuadeyeTransport({allowedURL:url=>url===URL,signal:caller.signal,requestIntervalMs:0,fetchImpl:async()=>{
  enter();await pending;return {status:200,url:URL,headers:new Headers({'content-type':'text/html'}),body:{cancel(){bodyCancels++}}}
 }})
 try{
  const operation=settled(io.read(URL));await entered;caller.abort(0)
  assert.deepEqual(await operation,{reason:0});release();await turn();await turn();assert.equal(bodyCancels,1)
 }finally{io.close()}
})
test('Quadeye caller reason wins over simultaneous metadata and cleanup getter failures',async()=>{
 const caller=new AbortController(),producer=Error('metadata producer failure'),cleanup=Error('cleanup getter failure')
 const response={get status(){caller.abort(null);throw producer},url:URL,headers:new Headers({'content-type':'text/html'}),
  get bodyUsed(){throw cleanup},body:{cancel(){}},
 }
 const io=currentQuadeyeTransport({allowedURL:url=>url===URL,signal:caller.signal,requestIntervalMs:0,fetchImpl:async()=>response})
 try{assert.deepEqual(await settled(io.read(URL)),{reason:null})}finally{io.close()}
})
test('Quadeye plain original header records retain an explicit200 access challenge before any entity read',async()=>{
 let reads=0
 const io=currentQuadeyeTransport({allowedURL:url=>url===URL,requestIntervalMs:0,fetchImpl:async()=>({
  status:200,url:URL,headers:{'content-type':'text/html','cf-mitigated':'challenge'},
  body:{getReader(){reads++;throw Error('Challenge entity must remain unread')},cancel(){}},
 })})
 try{
  const result=await settled(io.read(URL));assert.equal(result.reason?.status,200)
  assert.equal(result.reason?.failureKind,'blocked_or_access_denied');assert.equal(reads,0)
 }finally{io.close()}
})
