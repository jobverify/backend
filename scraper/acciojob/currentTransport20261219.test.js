import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createAcciojobScraper} from './script.js'

const url='https://acciojob.com/'
const response=(status,onCancel=()=>{})=>Object.defineProperty(new Response(new ReadableStream({cancel:onCancel}),{status,headers:{'content-type':'text/html'}}),'url',{value:url})

test('Accio classifies the genuine acquired corporate HTTP 502 as an upstream outage',async()=>{
 const original=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-http502-20261219.json.gz',import.meta.url))))
 let calls=0
 await assert.rejects(createAcciojobScraper().run({fetchImpl:async()=>{
  calls++;return Object.defineProperty(new Response(Buffer.from(original.bodyBase64,'base64'),{status:original.status,headers:original.headers}),'url',{value:original.finalUrl})
 }}),error=>error.httpStatus===502&&error.softFailure===true&&error.upstreamOutage===true&&error.failureKind==='network_or_timeout'&&error.sourceScopeComplete===false&&error.lifecycleCleanupAllowed===false)
 assert.equal(calls,1)
})

for(const status of [401,403,429,502])test('Accio retains in-budget public HTTP '+status+' without reading the body',async()=>{
 let reads=0,cancels=0,calls=0
 const value=response(status,()=>{cancels++});value.body.getReader=()=>{reads++;throw Error('An unavailable response body must not be read')}
 await assert.rejects(createAcciojobScraper().run({fetchImpl:async()=>{calls++;return value}}),error=>error.httpStatus===status&&error.failureKind===(status===502?'network_or_timeout':'blocked_or_access_denied'))
 assert.equal(calls,1);assert.equal(reads,0);assert.equal(cancels,1)
})

for(const status of [401,403,429,502])test('Accio keeps opaque caller identity during HTTP '+status+' cleanup',async()=>{
 const caller=new AbortController(),reason=Object.freeze({opaque:'during current native cleanup'})
 let reads=0,cancels=0;const value=response(status,()=>{cancels++;caller.abort(reason)})
 value.body.getReader=()=>{reads++;throw Error('No unavailable body read')}
 await assert.rejects(createAcciojobScraper().run({signal:caller.signal,fetchImpl:async()=>value}),error=>error===reason)
 assert.equal(reads,0);assert.equal(cancels,1)
})

test('Accio source entry includes synchronous caller option getters',async t=>{
 let now=0,calls=0;t.mock.method(performance,'now',()=>now)
 const options={timeoutMs:100,fetchImpl:async()=>{calls++;return response(502)},get onAudit(){now=101;return undefined}}
 await assert.rejects(createAcciojobScraper().run(options),error=>error.name==='TimeoutError')
 assert.equal(calls,0)
})

for(const status of [200,403,502])test('Accio rejects late '+status+' headers before body or HTTP qualification',async t=>{
 let now=0,cancels=0,reads=0;t.mock.method(performance,'now',()=>now)
 const value=response(status,()=>{cancels++});value.body.getReader=()=>{reads++;throw Error('No expired-body read')}
 await assert.rejects(createAcciojobScraper().run({timeoutMs:100,fetchImpl:async()=>{now=101;return value}}),error=>error.name==='TimeoutError')
 assert.equal(reads,0);assert.equal(cancels,1)
})

test('Accio late fetch rejection remains a source timeout',async t=>{
 let now=0;t.mock.method(performance,'now',()=>now)
 await assert.rejects(createAcciojobScraper().run({timeoutMs:100,fetchImpl:async()=>{now=101;throw Object.freeze(Error('Late transport failure'))}}),error=>error.name==='TimeoutError')
})

test('Accio in-budget denial survives cleanup-only source expiry',async t=>{
 let now=0;t.mock.method(performance,'now',()=>now)
 await assert.rejects(createAcciojobScraper().run({timeoutMs:100,fetchImpl:async()=>{now=50;return response(403,()=>{now=101})}}),error=>error.httpStatus===403)
})

test('Accio body read cannot overrun the absolute source clock',async t=>{
 let now=0,reads=0,cancels=0;t.mock.method(performance,'now',()=>now)
 const current=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-products-20261219.json.gz',import.meta.url))))
 const original=current.originals.find(p=>p.url===url),value=Object.defineProperty(new Response(Buffer.from(original.bodyBase64,'base64'),{status:200,headers:original.headers}),'url',{value:url})
 const get=value.body.getReader.bind(value.body)
 value.body.getReader=()=>{const reader=get();return{read(){reads++;now=101;return reader.read()},cancel(reason){cancels++;return reader.cancel(reason)},releaseLock(){reader.releaseLock()}}}
 await assert.rejects(createAcciojobScraper().run({timeoutMs:100,fetchImpl:async()=>value}),error=>error.name==='TimeoutError')
 assert.equal(reads,1);assert.equal(cancels,1)
})

for(const status of [401,403,429])test('Accio never-settling denial cancellation preserves admitted HTTP '+status,async()=>{
 let reads=0,cancels=0
 const body=new ReadableStream({pull(){reads++},cancel(){cancels++;return new Promise(()=>{})}},{highWaterMark:0})
 const value=Object.defineProperty(new Response(body,{status}),'url',{value:url})
 await assert.rejects(createAcciojobScraper().run({timeoutMs:5000,requestTimeoutMs:500,fetchImpl:async()=>value}),error=>error.httpStatus===status&&error.failureKind==='blocked_or_access_denied')
 assert.equal(reads,0);assert.equal(cancels,1)
})

test('Accio late request-only headers remain timeout while the source is healthy',async t=>{
 let now=0,cancels=0;t.mock.method(performance,'now',()=>now)
 await assert.rejects(createAcciojobScraper().run({timeoutMs:1000,requestTimeoutMs:10,fetchImpl:async()=>{now=11;return response(403,()=>{cancels++})}}),error=>error.name==='TimeoutError')
 assert.equal(cancels,1)
})
