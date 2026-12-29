import assert from 'node:assert/strict'
import test from 'node:test'
import {run} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {classifyScraperError} from '../../scraper-support/utils/failureClassification.js'

const CORPORATE='https://www.carrier.com/us/en/careers/'
const HANDOFF='https://jobs.carrier.com/en'
const FOREIGN='https://unrelated.example/board'
async function failure(operation){
 try{await operation()}catch(error){return error}
 assert.fail('The current source must reject the unavailable or unqualified response')
}
function packet({status=200,url=CORPORATE,redirected=false,challenge=false,cancel,stalled=false}={}){
 const activity={reads:0,cancels:0}
 const body=new ReadableStream({
  pull(controller){activity.reads++;if(!stalled){controller.enqueue(new TextEncoder().encode('<html><body>Controlled HTTP boundary</body></html>'));controller.close()}},
  cancel(){activity.cancels++;return cancel?.()},
 },{highWaterMark:0})
 const response=Object.defineProperties(new Response(body,{status,headers:{'content-type':'text/html; charset=UTF-8','retry-after':'7',...(challenge?{'cf-mitigated':'challenge'}:{})}}),{url:{value:url},redirected:{value:redirected}})
 return {response,activity}
}
function firstRead(t,response){
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  calls.push(url);assert.deepEqual(calls,[CORPORATE])
  assert.equal(init.method,'GET');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'manual');assert.equal(init.body,undefined)
  return response
 })
 return calls
}
function evidence(error,status,responseUrl=CORPORATE){
 assert.equal(error.status,status);assert.equal(error.httpStatus,status)
 assert.equal(error.requestedUrl,CORPORATE);assert.equal(error.responseUrl,responseUrl)
 assert.equal(error.sourceScopeComplete,false);assert.equal(error.lifecycleCleanupAllowed,false)
}

for(const [status,kind] of [[202,'upstream_response_pending'],[401,'blocked_or_access_denied'],[403,'blocked_or_access_denied'],[429,'blocked_or_access_denied'],[451,'blocked_or_access_denied'],[503,'network_or_timeout']]){
 test('current Carrier first GET preserves HTTP '+status+' evidence and terminates before another request',async t=>{
  const {response,activity}=packet({status}),calls=firstRead(t,response)
  const error=await failure(()=>run({signal:t.signal}));evidence(error,status)
  assert.equal(error.nativeUnavailable,true);assert.equal(error.abortRetries,true)
  assert.deepEqual(classifyScraperError(error),{softFailure:true,upstreamOutage:true,failureKind:kind})
  if(status===429)assert.equal(error.retryDelayMs,7000)
  assert.deepEqual(calls,[CORPORATE]);assert.deepEqual(activity,{reads:0,cancels:1})
 })
}

for(const status of [200,403])test('current Carrier wrong response URL remains hard with received HTTP '+status+' metadata',async t=>{
 const {response,activity}=packet({status,url:FOREIGN,challenge:true});firstRead(t,response)
 const error=await failure(()=>run({signal:t.signal}));evidence(error,status,FOREIGN)
 assert.equal(error.softFailure,false);assert.equal(error.abortRetries,true)
 assert.equal(error.nativeUnavailable,false)
 assert.deepEqual(classifyScraperError(error),{softFailure:false,upstreamOutage:false,failureKind:'parser_or_contract_error'})
 assert.deepEqual(activity,{reads:0,cancels:1})
})

test('current Carrier exact URL with an automatic redirect is a hard identity error with metadata',async t=>{
 const {response,activity}=packet({redirected:true});firstRead(t,response)
 const error=await failure(()=>run({signal:t.signal}));evidence(error,200)
 assert.equal(error.softFailure,false);assert.equal(error.abortRetries,true)
 assert.equal(classifyScraperError(error).failureKind,'parser_or_contract_error')
 assert.deepEqual(activity,{reads:0,cancels:1})
})

test('current Carrier matching HTTP 200 challenge is terminal and never consumed as a publication',async t=>{
 const {response,activity}=packet({challenge:true}),calls=firstRead(t,response)
 const error=await failure(()=>run({signal:t.signal}));evidence(error,200)
 assert.equal(error.accessChallenge,true);assert.equal(error.abortRetries,true)
 assert.equal(classifyScraperError(error).failureKind,'blocked_or_access_denied')
 assert.deepEqual(calls,[CORPORATE]);assert.deepEqual(activity,{reads:0,cancels:1})
})

test('current Carrier preserves received denial when body cancellation never settles',async t=>{
 const {response,activity}=packet({status:403,stalled:true,cancel:()=>new Promise(()=>{})});firstRead(t,response)
 const started=performance.now(),error=await failure(()=>run({signal:t.signal,timeoutMs:80}));evidence(error,403)
 assert.equal(classifyScraperError(error).failureKind,'blocked_or_access_denied')
 assert.deepEqual(activity,{reads:0,cancels:1});assert.ok(performance.now()-started<1500)
})

test('current Carrier returns an opaque caller reason during rejected-body disposal',async t=>{
 const owner=new AbortController(),reason={caller:'during-cancel'}
 const {response,activity}=packet({status:403,stalled:true,cancel:()=>{owner.abort(reason);return new Promise(()=>{})}});firstRead(t,response)
 assert.equal(await failure(()=>run({signal:owner.signal,timeoutMs:80})),reason)
 assert.deepEqual(activity,{reads:0,cancels:1})
})

test('current Carrier pre-aborted caller performs no request and preserves its exact reason',async t=>{
 const owner=new AbortController(),reason={caller:'before-read'};owner.abort(reason)
 let requests=0;t.mock.method(globalThis,'fetch',async()=>{requests++;assert.fail('No request after caller abort')})
 assert.equal(await failure(()=>run({signal:owner.signal})),reason);assert.equal(requests,0)
})

test('current Carrier preserves caller cancellation while a qualified HTTP 200 body is pending',async t=>{
 const owner=new AbortController(),reason={caller:'during-body'},activity={reads:0,cancels:0}
 const response=Object.defineProperty(new Response(new ReadableStream({pull(){activity.reads++;owner.abort(reason)},cancel(){activity.cancels++}},{highWaterMark:0}),{headers:{'content-type':'text/html'}}),'url',{value:CORPORATE})
 firstRead(t,response)
 assert.equal(await failure(()=>run({signal:owner.signal})),reason)
 await new Promise(resolve=>setImmediate(resolve))
 assert.deepEqual(activity,{reads:1,cancels:1})
})

test('registered current Carrier retains HTTP evidence without generic recovery or a successful empty result',async t=>{
 const providers=getScraperCatalog().filter(row=>row.source==='carrierglobal');assert.equal(providers.length,1)
 const {response,activity}=packet({status:429}),calls=firstRead(t,response)
 const error=await failure(()=>createCatalogScraper(providers[0]).run({signal:t.signal}));evidence(error,429)
 assert.equal(error.abortRetries,true);assert.equal(error.retryDelayMs,7000)
 assert.deepEqual(calls,[CORPORATE]);assert.deepEqual(activity,{reads:0,cancels:1})
})

test('qualified HTTP 200 remains consumable before the next declared authority read',async t=>{
 const {response,activity}=packet(),sentinel={stop:'after-positive-body'},calls=[]
 t.mock.method(globalThis,'fetch',async url=>{calls.push(url);if(calls.length===1){assert.equal(url,CORPORATE);return response}assert.equal(url,HANDOFF);throw sentinel})
 assert.equal(await failure(()=>run({signal:t.signal})),sentinel)
 assert.deepEqual(calls,[CORPORATE,HANDOFF]);assert.deepEqual(activity,{reads:1,cancels:0})
})
