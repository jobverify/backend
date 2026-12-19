import test from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {run} from './script.js'
import {classifyScraperError} from '../../scraper-support/utils/failureClassification.js'

const observed=promise=>promise.then(value=>({value}),error=>({error}))
const bounded=async promise=>Promise.race([observed(promise),delay(180).then(()=>({watchdog:true}))])

for(const status of [401,403,429,502])test('physical HTTP '+status+' retains its status and owns unread-body disposal',async()=>{
 let requests=0,reads=0,cancels=0
 const {error}=await observed(run({fetchImpl:async url=>{requests++;return{status,url,body:{cancel(){cancels++;return Promise.resolve()}},text:async()=>{reads++;throw Error('unread')}}}}))
 assert.equal(error.status,status);assert.equal(error.httpStatus,status);assert.equal(classifyScraperError(error).softFailure,true)
 assert.equal(classifyScraperError(error).failureKind,status===502?'network_or_timeout':'blocked_or_access_denied')
 assert.equal(requests,1);assert.equal(reads,0);assert.equal(cancels,1)
})

for(const status of [200,403])test('caller cancellation before HTTP '+status+' admission preserves the opaque reason',async()=>{
 const controller=new AbortController(),reason=Object.freeze({reason:'caller intent'});let reads=0,cancels=0
 const {error}=await observed(run({signal:controller.signal,fetchImpl:async url=>{controller.abort(reason);return{status,url,body:{cancel(){cancels++;return Promise.resolve()}},text:async()=>{reads++;return '<html></html>'}}}}))
 await delay(0);assert.equal(error,reason);assert.equal(reads,0);assert.equal(cancels,1)
})

for(const header of ['cf-mitigated','x-amzn-waf-action'])test(header+' challenge stops before reading a200 body',async()=>{
 let reads=0,cancels=0
 const {error}=await observed(run({fetchImpl:async url=>({status:200,url,headers:new Headers({[header]:'challenge'}),body:{cancel(){cancels++;return Promise.resolve()}},text:async()=>{reads++;return '<html></html>'}})}))
 assert.equal(error.status,200);assert.equal(error.accessChallenge,true);assert.equal(classifyScraperError(error).failureKind,'blocked_or_access_denied')
 assert.equal(reads,0);assert.equal(cancels,1)
})

test('a source request deadline settles even when an injected fetch never responds',async()=>{
 const result=await bounded(run({requestTimeoutMs:20,fetchImpl:()=>new Promise(()=>{})}))
 assert.equal(result.error?.name,'TimeoutError');assert.notEqual(result.watchdog,true)
})

test('caller cancellation settles even when an injected fetch ignores its signal',async()=>{
 const controller=new AbortController(),reason=Object.freeze({reason:'cancel ignored fetch'})
 const promise=bounded(run({signal:controller.signal,fetchImpl:()=>new Promise(()=>{})}));controller.abort(reason)
 assert.equal((await promise).error,reason)
})

test('a stalled actual response body is bounded and cancelled exactly once',async()=>{
 let cancels=0
 const result=await bounded(run({requestTimeoutMs:20,fetchImpl:async url=>Object.defineProperty(new Response(new ReadableStream({pull(){return new Promise(()=>{})},cancel(){cancels++}})), 'url',{value:url})}))
 assert.equal(result.error?.name,'TimeoutError');assert.equal(cancels,1)
})

test('a stalled legacy metadata-bearing text body is bounded without inventing a response',async()=>{
 const result=await bounded(run({requestTimeoutMs:20,fetchImpl:async url=>({status:200,url,text:()=>new Promise(()=>{})})}))
 assert.equal(result.error?.name,'TimeoutError')
})

test('a timely denial survives a never-settling body cancellation',async()=>{
 let cancels=0
 const result=await bounded(run({requestTimeoutMs:20,fetchImpl:async url=>({status:429,url,body:{cancel(){cancels++;return new Promise(()=>{})}},text:async()=>{throw Error('unread')}})}))
 assert.equal(result.error?.status,429);assert.equal(cancels,1)
})

test('a late response after the deadline is disposed without reading its body',async()=>{
 let deliver,reads=0,cancels=0
 const result=await bounded(run({requestTimeoutMs:20,fetchImpl:url=>new Promise(resolve=>{deliver=()=>resolve({status:200,url,body:{cancel(){cancels++;return Promise.resolve()}},text:async()=>{reads++;return '<html></html>'}})})}))
 assert.equal(result.error?.name,'TimeoutError');deliver();await delay(0)
 assert.equal(reads,0);assert.equal(cancels,1)
})

test('an original entity above4MiB is rejected without reading beyond the ceiling',async()=>{
 let cancels=0,pulls=0
 const stream=new ReadableStream({pull(controller){pulls++;controller.enqueue(new Uint8Array(4*1024*1024+1))},cancel(){cancels++}})
 const {error}=await observed(run({fetchImpl:async url=>Object.defineProperty(new Response(stream),'url',{value:url})}))
 assert.match(error.message,/byte ceiling/);assert.equal(cancels,1);assert.ok(pulls<=2)
})
