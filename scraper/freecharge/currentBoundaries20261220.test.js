import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run,createFreeChargeScraper} from './script.js'
import {createCurrentReader} from './currentRead20261220.js'
const HOME='https://careers.freecharge.in/',fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-public-discovery-20261220.json.gz',import.meta.url)))),plain=s=>{const u=new URL(s);u.hash='';return u.href}
async function exactReason(operation,reason){try{await operation();assert.fail('Expected exact caller cancellation')}catch(error){assert.equal(error,reason)}}
test('captured null caller wins before a later source option getter',async()=>{const c=new AbortController();let next=0,reads=0;await exactReason(()=>run({signal:c.signal,get sourceTimeoutMs(){c.abort(null);return undefined},get requestTimeoutMs(){next++;throw Error('Later getter')},fetchImpl(){reads++}}),null);assert.equal(next,0);assert.equal(reads,0)})
test('captured frozen caller wins before a factory default fallback getter',async()=>{const c=new AbortController(),reason=Object.freeze({cancelled:'factory'});let next=0;const scraper=createFreeChargeScraper({get requestTimeoutMs(){next++;throw Error('Default getter')}});await exactReason(()=>scraper.run({signal:c.signal,get requestTimeoutMs(){c.abort(reason);return undefined}}),reason);assert.equal(next,0)})
test('entry budget includes the source-budget getter before any next option work',async t=>{let clock=0,next=0,reads=0;t.mock.method(performance,'now',()=>clock);await assert.rejects(run({get sourceTimeoutMs(){clock=150;return 100},get requestTimeoutMs(){next++;throw Error('Later getter')},fetchImpl(){reads++}}),e=>e.name==='TimeoutError');assert.equal(next,0);assert.equal(reads,0)})
test('timely public denials preserve status and never read the body or continue',async()=>{for(const status of[401,403,429]){let reads=0,bodyReads=0;await assert.rejects(run({requestIntervalMs:0,fetchImpl:()=>{reads++;return{status,url:HOME,headers:new Headers({'content-type':'text/html'}),body:{getReader(){bodyReads++;throw Error('Denied entity')},cancel:async()=>{}}}}}),e=>e.httpStatus===status&&e.failureKind==='blocked_or_access_denied'&&e.abortRetries===true&&e.nativeCollectionEvidence.sourceScopeComplete===false);assert.equal(reads,1);assert.equal(bodyReads,0)}})
test('late response headers cannot turn an expired request into a timely HTTP denial',async t=>{let clock=0,bodyReads=0;t.mock.method(performance,'now',()=>clock);await assert.rejects(run({sourceTimeoutMs:100,requestTimeoutMs:10,requestIntervalMs:0,fetchImpl:()=>{clock=20;return{status:403,url:HOME,headers:new Headers({'content-type':'text/html'}),body:{getReader(){bodyReads++;throw Error('Entity')},cancel:async()=>{}}}}}),e=>e.name==='TimeoutError');assert.equal(bodyReads,0)})
test('a timely physical denial survives deadline expiry caused only by disposal',async t=>{let clock=0;t.mock.method(performance,'now',()=>clock);await assert.rejects(run({sourceTimeoutMs:100,requestTimeoutMs:50,requestIntervalMs:0,fetchImpl:()=>({status:403,url:HOME,headers:new Headers({'content-type':'text/html'}),body:{getReader(){throw Error('Denied entity')},cancel(){clock=200;return Promise.resolve()}}})}),e=>e.httpStatus===403&&e.failureKind==='blocked_or_access_denied')})
test('final owned cleanup preserves exact frozen null and zero caller reasons',async()=>{for(const reason of[Object.freeze({final:'caller'}),null,0]){const caller=new AbortController();let reads=0;await exactReason(()=>run({signal:caller.signal,requestIntervalMs:0,fetchImpl:async(url,init)=>{reads++;const p=fixture.packets.find(p=>plain(p.url)===plain(url));assert(p);if(reads===12)init.signal.addEventListener('abort',()=>caller.abort(reason),{once:true});return Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),'url',{value:p.finalURL})}}),reason);assert.equal(reads,12)}})
test('an expired unresolved reader thenable keeps the original body disposal owner',async t=>{let clock=0,thenCalls=0,cancels=0;t.mock.method(performance,'now',()=>clock);const io=createCurrentReader({sourceTimeoutMs:100,requestTimeoutMs:50,requestIntervalMs:0,fetchImpl:()=>({status:200,url:HOME,headers:new Headers({'content-type':'text/html'}),body:{getReader(){return{get then(){clock=200;return()=>{thenCalls++}}}},cancel:async()=>{cancels++}}})},[[HOME,'html']]);try{await assert.rejects(io.read(HOME),e=>e.name==='TimeoutError');assert.equal(thenCalls,0);assert.equal(cancels,1)}finally{io.close()}})
test('default physical transport starts sequential public reads at least 1100 ms apart',async t=>{
 const starts=[]
 t.mock.method(globalThis,'fetch',async url=>{
  starts.push(performance.now())
  return Object.defineProperty(new Response('<html></html>',{headers:{'content-type':'text/html'}}),'url',{value:url})
 })
 const io=createCurrentReader({},[[HOME,'html']])
 try{
  await io.read(HOME)
  await io.read(HOME)
  assert.equal(starts.length,2)
  assert(starts[1]-starts[0]>=1100,'Physical requests were started less than 1100 ms apart')
 }finally{io.close()}
})
test('physical request interval below 1100 ms is rejected before a public request',()=>{
 let io
 try{assert.throws(()=>{io=createCurrentReader({requestIntervalMs:1099},[[HOME,'html']])},/invalid native request bounds/)}
 finally{io?.close()}
})
