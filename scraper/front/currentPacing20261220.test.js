import assert from 'node:assert/strict'
import test from 'node:test'
import {setImmediate} from 'node:timers/promises'
import timers from 'node:timers/promises'
import {syncBuiltinESMExports} from 'node:module'
import {createCurrentReader} from './currentRead20261220.js'

const HOME='https://front.com/jobs'
const response=url=>Object.defineProperty(new Response('<html></html>',{headers:{'content-type':'text/html'}}),'url',{value:url})
function controlled(t,options={}){
 let now=0
 const starts=[]
 t.mock.timers.enable({apis:['setTimeout']})
 t.mock.method(performance,'now',()=>now)
 t.mock.method(globalThis,'fetch',async url=>{starts.push(now);return response(url)})
 return{starts,io:createCurrentReader(options,[[HOME,'html']]),at:value=>{now=value}}
}

test('Front default pacing waits again when its timer wakes before the monotonic boundary',async t=>{
 let now=0
 const starts=[],waits=[]
 t.mock.method(performance,'now',()=>now)
 t.mock.method(globalThis,'fetch',async url=>{starts.push(now);return response(url)})
 const wait=t.mock.method(timers,'setTimeout',async (milliseconds,value,{signal}={})=>{
  signal?.throwIfAborted();waits.push(milliseconds)
  assert.ok(waits.length<=2,'pacing must settle at its known monotonic boundary')
  now=waits.length===1?1099:1100
  return value
 })
 syncBuiltinESMExports()
 const io=createCurrentReader({},[[HOME,'html']])
 try{
  await io.read(HOME)
  await io.read(HOME)
  assert.deepEqual(starts,[0,1100],'an early timer wake must not dispatch the second read')
  assert.deepEqual(waits,[1100,1])
 }finally{io.close();wait.mock.restore();syncBuiltinESMExports()}
})

test('Front preserves the exact caller abort while pacing and dispatches no next request',async t=>{
 const caller=new AbortController(),reason=Object.freeze({cancelled:'during-front-pacing'})
 const {io,starts,at}=controlled(t,{signal:caller.signal})
 try{
  await io.read(HOME)
  const pending=io.read(HOME)
  const rejected=assert.rejects(pending,error=>error===reason)
  at(500);caller.abort(reason);await rejected
  at(2000);t.mock.timers.tick(2000);await setImmediate()
  assert.deepEqual(starts,[0])
 }finally{assert.throws(()=>io.close(),error=>error===reason)}
})

test('Front source deadline includes the pacing wait without dispatch after expiry',async t=>{
 const {io,starts,at}=controlled(t,{sourceTimeoutMs:1000})
 try{
  await io.read(HOME)
  const rejected=assert.rejects(io.read(HOME),error=>error.name==='TimeoutError'&&/Front|front/.test(error.message))
  at(1000);t.mock.timers.tick(1000);await rejected
  assert.deepEqual(starts,[0])
 }finally{io.close()}
})

test('Front rejects a production interval below 1100 ms before any request',t=>{
 let reads=0
 t.mock.method(globalThis,'fetch',()=>{reads++;throw Error('No request expected')})
 assert.throws(()=>createCurrentReader({requestIntervalMs:1099},[[HOME,'html']]),/invalid native request bounds/)
 assert.equal(reads,0)
})

test('Front default reader physically spaces consecutive dispatches by at least 1100 ms',async t=>{
 const starts=[]
 t.mock.method(globalThis,'fetch',async url=>{starts.push(performance.now());return response(url)})
 const io=createCurrentReader({},[[HOME,'html']])
 try{
  await io.read(HOME);await io.read(HOME)
  assert.equal(starts.length,2)
  assert.ok(starts[1]-starts[0]>=1100,'physical spacing was '+(starts[1]-starts[0])+' ms')
 }finally{io.close()}
})
