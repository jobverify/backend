import test from 'node:test'
import assert from 'node:assert/strict'
import {run} from './script.js'
for(const status of [401,403,429])test('Tenable stops an observed denied origin before retries or another surface HTTP '+status,async()=>{
 let calls=0
 await assert.rejects(run({fetchImpl:async url=>{
  calls++
  const body=new ReadableStream({start(controller){controller.error(new Error('Unreadable denied body'))}})
  return Object.defineProperty(new Response(body,{status,headers:{'content-type':'text/html'}}),'url',{value:url})
 }}),error=>error.httpStatus===status&&error.abortRetries===true&&error.failureKind==='blocked_or_access_denied'&&error.lifecycleCleanupAllowed===false)
 assert.equal(calls,1)
})
test('Tenable preserves an opaque pre-request caller cancellation',async()=>{
 const controller=new AbortController(),reason=Object.freeze({caller:'opaque'});controller.abort(reason)
 let calls=0
 await assert.rejects(run({signal:controller.signal,fetchImpl:async()=>{calls++;throw new Error('No request')}}),error=>error===reason)
 assert.equal(calls,0)
})
