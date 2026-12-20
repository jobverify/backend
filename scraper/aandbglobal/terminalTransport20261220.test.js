import fs from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
globalThis.fetch=async()=>{throw Error('Terminal transport tests forbid real network')}
const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
const source="aandbglobal",url="https://aandbglobal.com/",packet=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/terminal-original-20261220.json.gz',import.meta.url)))),provider=()=>getScraperCatalog().find(p=>p.source===source),settle=p=>p.then(value=>({value}),error=>({error}))
const makeDNS=()=>new TypeError('fetch failed',{cause:Object.assign(Error('getaddrinfo ENOTFOUND '+new URL(url).hostname),{code:'ENOTFOUND'})})
function mock(t,kind,{caller=new AbortController(),onCancel=()=>{},urlGet}={}){
 let calls=0,entities=0,cancels=0;const dns=makeDNS(),guard=Object.freeze({unexpected:'request-after-terminal'})
 t.mock.method(globalThis,'fetch',async(input)=>{calls++;if(calls>1){caller.abort(guard);throw guard}assert.equal(String(input),url)
  if(kind==='dns')throw dns
  const response=new Response('SYNTHETIC ENTITY; must never be read',{status:kind,headers:{'content-type':'text/html'}})
  Object.defineProperty(response,'url',{get:()=>urlGet?urlGet():url});Object.defineProperty(response,'redirected',{value:false})
  t.mock.method(response,'text',async()=>{entities++;return 'SYNTHETIC ENTITY'})
  t.mock.method(response.body,'cancel',()=>{cancels++;onCancel();return Promise.resolve()})
  return response
 });return{caller,dns,counts:()=>({calls,entities,cancels})}
}
test('genuine first attempt receipt remains an external blocker, not a qualified inventory',()=>{
 assert.equal(packet.url,url);assert.equal(packet.bodyComplete,false)
 if(source==='aandbglobal'){assert.equal(packet.status,undefined);assert.equal(packet.error.causeCode,'ENOTFOUND')}
 else{assert.equal(packet.status,403);assert.equal(packet.denialBodyNotRead,true)}
})
for(const kind of ['dns',401,403,429])test('default registered '+kind+' preserves terminal cause/status and prevents subsequent source/recovery reads',async t=>{
 const io=mock(t,kind),result=await settle(createCatalogScraper(provider()).run({signal:io.caller.signal})),error=result.error
 assert(error,'Terminal request must fail');assert.equal(io.counts().calls,1,'No retry/recovery/guessed route after terminal request');assert.equal(io.counts().entities,0)
 assert.equal(error.softFailure,true);assert.equal(error.abortRetries,true);assert.equal(error.sourceScopeComplete,false);assert.equal(error.lifecycleCleanupAllowed,false)
 const audit=error.nativeCollectionEvidence;assert.equal(audit.source,source);assert.equal(audit.rawPages.length,1);assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.lifecycleCleanupAllowed,false);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
 assert.equal(audit.rawPages[0].method,'GET');assert.equal(audit.rawPages[0].request.redirect,'manual');assert.equal(audit.rawPages[0].request.credentials,'omit')
 if(kind==='dns'){assert(error===io.dns,'Original DNS error identity must remain');assert.equal(error.cause.code,'ENOTFOUND');assert.equal(error.failureKind,'network_or_timeout');assert.equal(audit.rawPages[0].status,undefined)}
 else{assert.equal(error.status,kind);assert.equal(error.failureKind,'blocked_or_access_denied');assert.equal(audit.rawPages[0].status,kind);assert.equal(audit.rawPages[0].bodyComplete,false);assert.equal(io.counts().cancels,1)}
})
test('source-specific routing cannot replace a terminal failure with explicit generic recovery',async t=>{
 const io=mock(t,403);let recoveryCalls=0;const recovery={fetchImpl(){recoveryCalls++;throw Error('Forbidden generic recovery')}}
 const result=await settle(createCatalogScraper(provider()).run({signal:io.caller.signal,emptyOnlyRecovery:recovery,softFailureRecovery:recovery}));assert.equal(result.error?.status,403);assert.equal(io.counts().calls,1);assert.equal(recoveryCalls,0);assert.equal(provider().authoritativeCurrentPublication,true);assert.equal(provider().sourceScopeComplete,false);assert.equal(provider().lifecycleCleanupAllowed,false)
})
for(const reason of [null,0,Object.freeze({caller:'pre-request'})])test('pre-aborted caller retains exact reason without fetch '+String(reason),async t=>{
 const caller=new AbortController();caller.abort(reason);let calls=0;t.mock.method(globalThis,'fetch',()=>{calls++;throw Error('No request after cancellation')})
 const result=await settle(createCatalogScraper(provider()).run({signal:caller.signal}));assert(result.error===reason,'Exact caller reason changed');assert.equal(calls,0)
})
for(const reason of [null,0,Object.freeze({caller:'denial-disposal'})])test('denial disposal retains exact caller reason '+String(reason),async t=>{
 const caller=new AbortController(),io=mock(t,403,{caller,onCancel:()=>caller.abort(reason)}),result=await settle(createCatalogScraper(provider()).run({signal:caller.signal}));assert(result.error===reason,'Exact caller reason changed');assert.equal(io.counts().calls,1);assert.equal(io.counts().entities,0);assert.equal(io.counts().cancels,1)
})
test('timely known denial survives later metadata expiry and a throwing URL getter',async t=>{
 let clock=0;t.mock.method(performance,'now',()=>clock);const io=mock(t,403,{urlGet(){clock=25000;throw Error('Unusable late metadata')}}),result=await settle(createCatalogScraper(provider()).run({signal:io.caller.signal}));assert.equal(result.error?.status,403);assert.equal(result.error?.nativeCollectionEvidence.rawPages[0].status,403);assert.deepEqual(io.counts(),{calls:1,entities:0,cancels:1})
})
