import assert from 'node:assert/strict'
import test from 'node:test'
import {createAdidasPublicRead,isAdidasTransportFailure} from './publicRead.js'
import {CAREERS} from './nativeModels.js'

const response=()=>Object.defineProperty(new Response('<html></html>',{
 status:200,headers:{'content-type':'text/html'},
}),'url',{value:CAREERS})
const clock=t=>t.mock.timers.enable({apis:['setTimeout','Date'],now:Date.parse('2026-12-20T18:00:00Z')})

test('Adidas default physical dispatch spacing is at least 1100 ms',async t=>{
 const starts=[]
 t.mock.method(globalThis,'fetch',async()=>{starts.push(performance.now());return response()})
 const transport=createAdidasPublicRead({},[])
 try{
  await transport.read(CAREERS)
  await transport.read(CAREERS)
  assert.equal(starts.length,2)
  assert.ok(starts[1]-starts[0]>=1100,'Observed dispatch gap: '+(starts[1]-starts[0]))
 }finally{transport.close()}
})

test('Adidas live pacing rejects a configured interval below 1100 ms',()=>{
 let transport
 try{assert.throws(()=>{transport=createAdidasPublicRead({minIntervalMs:1000},[])},/invalid source pacing/)}
 finally{transport?.close()}
})

test('Adidas pacing rechecks monotonic elapsed time after an early timer wake',async t=>{
 const instants=[0,0,1099,1099,1101,1101]
 let clockReads=0,calls=0
 t.mock.method(performance,'now',()=>{
  assert.ok(clockReads<instants.length,'Unexpected monotonic clock read')
  return instants[clockReads++]
 })
 const transport=createAdidasPublicRead({minIntervalMs:1100,fetchImpl:async()=>{
  calls++
  if(calls===2)assert.equal(clockReads,6,'An early wake must be rechecked before dispatch')
  return response()
 }},[])
 try{
  await transport.read(CAREERS)
  await transport.read(CAREERS)
  assert.equal(calls,2)
  assert.equal(clockReads,6)
 }finally{transport.close()}
})

test('Adidas caller abort during a pacing wait prevents another dispatch',async t=>{
 clock(t)
 t.mock.method(performance,'now',()=>100)
 const owner=new AbortController(),reason=Error('caller stopped during pacing')
 let calls=0
 const transport=createAdidasPublicRead({signal:owner.signal,minIntervalMs:1100,fetchImpl:async()=>{calls++;return response()}},[])
 try{
  await transport.read(CAREERS)
  const pending=transport.read(CAREERS)
  const rejected=assert.rejects(pending,error=>error===reason)
  owner.abort(reason)
  await rejected
  assert.equal(calls,1)
  await assert.rejects(transport.read(CAREERS),error=>error===reason)
  assert.equal(calls,1)
 }finally{transport.close()}
})

test('Adidas source deadline includes pacing and prevents a late dispatch',async t=>{
 clock(t)
 t.mock.method(performance,'now',()=>100)
 let calls=0
 const transport=createAdidasPublicRead({minIntervalMs:1100,fetchImpl:async()=>{calls++;return response()}},[])
 try{
  await transport.read(CAREERS)
  t.mock.timers.tick(179999)
  const pending=transport.read(CAREERS)
  const rejected=assert.rejects(pending,error=>{
   assert.equal(error.code,'ETIMEDOUT')
   assert.equal(error.timeoutMs,180000)
   assert.equal(isAdidasTransportFailure(error),true)
   return true
  })
  t.mock.timers.tick(1)
  await rejected
  assert.equal(calls,1)
  assert.equal(transport.signal.aborted,true)
 }finally{transport.close()}
})
