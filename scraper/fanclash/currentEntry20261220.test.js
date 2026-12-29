import fs from'node:fs'
import{gunzipSync}from'node:zlib'
import assert from'node:assert/strict'
import test from'node:test'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-redirect20261220.json.gz',import.meta.url)))),url=fixture.receipt.url
const{run}=await import('./script.js')
function redirect({status=302,location=fixture.receipt.headers.location,headers={}}={},state={}){return{url,status,headers:new Headers({...fixture.receipt.headers,location,...headers}),body:{getReader(){state.entityReads=(state.entityReads??0)+1;throw Error('Terminal entity must stay unread')},cancel(){state.cancels=(state.cancels??0)+1;return Promise.resolve()}}}}
async function attempt(response,options={}){let calls=0,error,jobs;const requests=[];try{jobs=await run({requestIntervalMs:0,fetchImpl:async(u,init)=>{calls++;requests.push({url:u,init});return typeof response==='function'?response(u,init):response},...options})}catch(e){error=e}return{calls,requests,error,jobs}}
test('The genuine configured 302 is a coverage gap with its entity unread',async()=>{
 const state={},result=await attempt(redirect({},state))
 assert.ifError(result.error)
 assert.equal(result.calls,1)
 assert.deepEqual(result.jobs,[])
 assert.equal(result.requests[0].url,url)
 assert.equal(result.requests[0].init.redirect,'manual')
 assert.equal(result.requests[0].init.credentials,'omit')
 assert.equal(result.requests[0].init.method,'GET')
 assert.equal(state.entityReads??0,0)
 assert.equal(state.cancels,1)
 const audit=result.jobs.nativeCollectionEvidence,receipt=audit.receipts[0],inventory=readInventoryEvidence(result.jobs)
 assert.equal(receipt.status,302)
 assert.equal(receipt.headers.location,fixture.receipt.headers.location)
 assert.equal(receipt.bodyComplete,false)
 assert.equal(audit.companyGlobalTotal,null)
 assert.equal(audit.lifecycleCleanupAllowed,false)
 assert.equal(inventory.status,'coverage-gap')
 assert.equal(inventory.reportedTotal,null)
 assert.equal(inventory.firstParty,false)
})
test('an access challenge at the exact parked Location remains terminal',async()=>{
 const state={},result=await attempt(redirect({headers:{'cf-mitigated':'challenge'}},state))
 assert.equal(result.calls,1)
 assert.equal(result.jobs,undefined)
 assert.equal(result.error.cause.accessChallenge,true)
 assert.equal(result.error.status,302)
 assert.equal(state.entityReads??0,0)
 assert.equal(state.cancels,1)
})
test('A different literal redirect target remains retained unavailable authority, never an automatically visited board',async()=>{const location='https://other.example/unknown-careers',r=await attempt(redirect({location}));assert(r.error);assert.equal(r.calls,1);assert.equal(r.error.status,302);assert.equal(r.error.nativeCollectionEvidence.receipts[0].headers.location,location);assert.equal(r.error.lifecycleCleanupAllowed,false)})
for(const status of[401,403,429])test('Current denied'+status+' preserves status and stops before entity or later request',async()=>{const state={},r=await attempt(redirect({status},state));assert(r.error);assert.equal(r.error.httpStatus,status);assert.equal(r.error.abortRetries,true);assert.equal(r.calls,1);assert.equal(state.entityReads??0,0);assert.equal(state.cancels,1);assert.equal(r.error.failureKind,'blocked_or_access_denied')})
test('Current TLS failure is terminal with exact original cause and no HTTP downgrade',async()=>{const cause=Object.assign(new TypeError('fetch failed'),{cause:{code:'DEPTH_ZERO_SELF_SIGNED_CERT',message:'self-signed certificate'}}),r=await attempt(()=>{throw cause});assert(r.error);assert.equal(r.calls,1);assert.equal(r.error.cause,cause);assert.equal(r.error.failureKind,'network_or_timeout');assert(r.requests.every(r=>r.url===url&&r.url.startsWith('https:')))})
test('Current socket failure is terminal without alternate host or path fallback',async()=>{const cause=Object.assign(new TypeError('fetch failed'),{cause:{code:'ECONNRESET',message:'socket hang up'}}),r=await attempt(()=>{throw cause});assert(r.error);assert.equal(r.calls,1);assert.equal(r.error.cause,cause);assert.equal(r.error.lifecycleCleanupAllowed,false)})
test('A future HTTP200 retains its whole original content but cannot silently authorize empty inventory',async()=>{const body='<html><title>Changed source</title><body><h1>Current openings</h1><p>Mandatory native criteria require review.</p></body></html>',response=Object.defineProperty(new Response(body,{headers:{'content-type':'text/html'}}),'url',{value:url}),r=await attempt(response);assert(r.error);assert.equal(r.calls,1);assert.equal(r.error.nativeCollectionEvidence.originalHomepageHTML,body);assert.equal(r.error.inventoryEvidence.status,'coverage-gap');assert.equal(r.error.inventoryEvidence.reportedTotal,null)})
test('Current entry preserves exact caller reason before later getters',async()=>{const reason=Object.freeze({fanclash:'caller'});let later=0;await assert.rejects(run({signal:AbortSignal.abort(reason),get sourceTimeoutMs(){later++;return 1000}}),e=>e===reason);assert.equal(later,0)})
test('Current source budget getter is charged before any transport getter',async()=>{let later=0;await assert.rejects(run({get sourceTimeoutMs(){Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,35);return 10},get fetchImpl(){later++;return async()=>redirect()}}),e=>e.name==='TimeoutError');assert.equal(later,0)})
test('Current and legacy transports cannot be mixed into a default fallback',async()=>{let calls=0;await assert.rejects(run({fetchImpl:async()=>{calls++;return redirect()},fetchPage:async()=>{calls++;return{}}}),/mixed/);assert.equal(calls,0)})
