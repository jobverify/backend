import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {runCurrentHuntressProgramme} from './currentProgramme.js'
import {BOARD} from './currentProgrammeData.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-discovery-20261219.json.gz',import.meta.url))))
const packets=new Map(fixture.packets.map(packet=>[packet.url,packet])),page2=BOARD+'?page=2'
function replay(status,{stalled=false,cancel=()=>{},before=()=>{},reject=false,headers={},readEffect=()=>{},acquireEffect=()=>{}}={}){
 const stats={requests:0,readers:0,reads:0,cancels:0}
 let readerCancellations=0
 const options={now:()=>fixture.capturedAt,sourceTimeoutMs:5000,requestTimeoutMs:250,requestIntervalMs:0,fetchImpl:async(url,init)=>{
  stats.requests++;assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const packet=packets.get(url);assert.ok(packet,'Only genuine retained current URLs')
  if(url!==page2)return Object.defineProperty(new Response(Buffer.from(packet.bodyBase64,'base64'),{status:packet.status,headers:packet.headers}),'url',{value:packet.finalUrl})
  before();if(reject)throw Error('Synthetic transport rejection')
  const stream=new ReadableStream({start(controller){if(!stalled){controller.enqueue(new TextEncoder().encode('Denied'));controller.close()}},cancel(){stats.cancels++;return cancel()}})
  const value=Object.defineProperty(new Response(stream,{status,headers:{...packet.headers,...headers}}),'url',{value:packet.finalUrl})
  const get=value.body.getReader.bind(value.body)
  value.body.getReader=()=>{stats.readers++;const reader=get(),read=reader.read.bind(reader),cancel=reader.cancel.bind(reader);acquireEffect();reader.read=()=>{stats.reads++;const result=read();readEffect();return result};reader.cancel=reason=>{readerCancellations++;return cancel(reason)};return reader}
  return value
 }}
 return{stats,options,get readerCancellations(){return readerCancellations}}
}
for(const status of [401,403,429])for(const stalled of [false,true])test('Huntress '+status+' '+(stalled?'stalled':'finite')+' denied body is never acquired and original status survives',async()=>{
 const r=replay(status,{stalled})
 await assert.rejects(runCurrentHuntressProgramme(r.options),error=>{
  assert.equal(error.status,status);assert.equal(error.failureKind,'blocked_or_access_denied')
  assert.equal(error.nativeCollectionEvidence.rawResponses.at(-1).status,status)
  assert.equal(error.nativeCollectionEvidence.currentPublishedProgrammeComplete,false)
  assert.equal(error.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
  return true
 })
 assert.deepEqual(r.stats,{requests:3,readers:0,reads:0,cancels:1})
})
for(const status of [401,403,429])test('Huntress '+status+' denied disposal preserves exact opaque caller reason and one cancellation',async()=>{
 const caller=new AbortController(),reason=Object.freeze({caller:'denied-body-'+status}),r=replay(status,{stalled:true,cancel:()=>caller.abort(reason)})
 await assert.rejects(runCurrentHuntressProgramme({...r.options,signal:caller.signal}),error=>error===reason)
 assert.deepEqual(r.stats,{requests:3,readers:0,reads:0,cancels:1})
})
test('Huntress admitted in-budget denial survives source-only cleanup expiry',async t=>{
 let clock=0;t.mock.method(performance,'now',()=>clock)
 const r=replay(403,{stalled:true,cancel:()=>{clock=5001}})
 await assert.rejects(runCurrentHuntressProgramme(r.options),error=>error.status===403&&error.failureKind==='blocked_or_access_denied')
 assert.deepEqual(r.stats,{requests:3,readers:0,reads:0,cancels:1})
})
for(const expiry of ['source','request'])test('Huntress late denied headers after '+expiry+' deadline remain timeout and dispose unread body',async t=>{
 let clock=0;t.mock.method(performance,'now',()=>clock)
 const r=replay(403,{stalled:true,before:()=>{clock=expiry==='source'?5001:251}})
 await assert.rejects(runCurrentHuntressProgramme(r.options),error=>error.name==='TimeoutError')
 assert.deepEqual(r.stats,{requests:3,readers:0,reads:0,cancels:1})
})
test('Huntress rejected fetch after source deadline remains original absolute timeout',async t=>{
 let clock=0;t.mock.method(performance,'now',()=>clock)
 const r=replay(403,{reject:true,before:()=>{clock=5001}})
 await assert.rejects(runCurrentHuntressProgramme(r.options),error=>error.name==='TimeoutError');assert.equal(r.stats.requests,3)
})
test('Huntress stalled denial cancellation cannot hide the observed HTTP status',async()=>{
 const r=replay(429,{stalled:true,cancel:()=>new Promise(()=>{})})
 await assert.rejects(runCurrentHuntressProgramme(r.options),error=>error.status===429&&error.failureKind==='blocked_or_access_denied')
 assert.deepEqual(r.stats,{requests:3,readers:0,reads:0,cancels:1})
})
test('Huntress explicit HTTP200 access challenge stops before body acquisition',async()=>{
 const r=replay(200,{stalled:true,headers:{'cf-mitigated':'challenge'}})
 await assert.rejects(runCurrentHuntressProgramme(r.options),error=>error.status===200&&error.accessChallenge===true&&error.failureKind==='blocked_or_access_denied')
 assert.deepEqual(r.stats,{requests:3,readers:0,reads:0,cancels:1})
})
test('Huntress stops consuming successful response after synchronous body-read deadline overrun',async t=>{
 let clock=0;t.mock.method(performance,'now',()=>clock)
 const r=replay(200,{readEffect:()=>{clock=5001}})
 await assert.rejects(runCurrentHuntressProgramme(r.options),error=>error.name==='TimeoutError')
 // The finite stream has closed after its only data chunk. Its reader still
 // receives one owned cancellation, without a second underlying stream call.
 assert.deepEqual(r.stats,{requests:3,readers:1,reads:1,cancels:0});assert.equal(r.readerCancellations,1)
})
test('Huntress stops before reading after synchronous reader-acquisition deadline overrun',async t=>{
 let clock=0;t.mock.method(performance,'now',()=>clock)
 const r=replay(200,{acquireEffect:()=>{clock=5001}})
 await assert.rejects(runCurrentHuntressProgramme(r.options),error=>error.name==='TimeoutError')
 assert.deepEqual(r.stats,{requests:3,readers:1,reads:0,cancels:1})
})
