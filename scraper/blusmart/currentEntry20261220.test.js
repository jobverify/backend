import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
globalThis.fetch=async()=>{throw Error('Offline BluSmart tests forbid network')}
const {run,HOMEPAGE_URL}=await import('./script.js')
const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
const provider=getScraperCatalog().find(p=>p.source==='blusmart')
const original=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/configured-redirect-20261220.json.gz',import.meta.url))))
function setup(t,status=original.status){
 const calls=[];let reads=0,cancels=0
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  calls.push({url:String(url),method:init.method,redirect:init.redirect,credentials:init.credentials})
  assert.equal(String(url),HOMEPAGE_URL);assert.equal(calls.length,1,'No generic or guessed acquisition')
  return{url:HOMEPAGE_URL,status,redirected:false,headers:new Headers(original.headers),body:{getReader(){reads++;throw Error('Terminal entity must remain unread')},cancel(){cancels++}}}
 })
 return{calls,get reads(){return reads},get cancels(){return cancels}}
}
test('genuine configured302 stays terminal with exact Location and unknown inventory on DEFAULT registered entry',async t=>{
 const io=setup(t),result=await createCatalogScraper(provider).run().then(jobs=>({jobs}),error=>({error}))
 assert.equal(result.error.httpStatus,302);assert.equal(io.calls.length,1);assert.equal(io.reads,0);assert.equal(io.cancels,1)
 assert.deepEqual(io.calls[0],{url:HOMEPAGE_URL,method:'GET',redirect:'manual',credentials:'omit'})
 const audit=result.error.nativeCollectionEvidence;assert.equal(audit.receipts[0].headers.location,original.headers.location)
 assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.sourceListingComplete,false);assert.equal(audit.lifecycleCleanupAllowed,false)
})
for(const status of[401,403,429])test(`synthetic physical${status} is retained before body and stops default acquisition`,async t=>{
 const io=setup(t,status),result=await createCatalogScraper(provider).run().then(jobs=>({jobs}),error=>({error}))
 assert.equal(result.error.httpStatus,status);assert.equal(io.calls.length,1);assert.equal(io.reads,0);assert.equal(io.cancels,1)
 assert.equal(result.error.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
})
test('synthetic unknown200 preserves complete raw document but cannot become company zero',async t=>{
 const html='<html><title>SYNTHETIC unknown current publisher</title><body>No reviewed recruitment authority</body></html>';let calls=0
 t.mock.method(globalThis,'fetch',async(url)=>{calls++;return Object.defineProperty(new Response(html,{headers:{'content-type':'text/html'}}),'url',{value:String(url)})})
 const result=await createCatalogScraper(provider).run().then(jobs=>({jobs}),error=>({error}))
 assert.equal(calls,1);assert.equal(result.jobs,undefined);assert.equal(result.error.nativeCollectionEvidence.originalHomepageHTML,html)
 assert.equal(result.error.nativeCollectionEvidence.companyIndiaTotal,null);assert.equal(result.error.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
})
test('an explicit generic recovery transport cannot replace source-owned terminal302 evidence',async t=>{
 const io=setup(t);let recovery=0
 const result=await createCatalogScraper(provider).run({softFailureRecovery:{fetchImpl:async()=>{recovery++;throw Error('No alternate source')}}}).then(jobs=>({jobs}),error=>({error}))
 assert.equal(result.error.httpStatus,302);assert.equal(io.calls.length,1);assert.equal(recovery,0)
})
for(const reason of[null,0,Object.freeze({caller:'BluSmart'})])test(`exact caller abort stops entry and later getters ${String(reason)}`,async()=>{
 const caller=new AbortController();let later=0
 const options={signal:caller.signal,get fetchText(){caller.abort(reason);return undefined},get fetchPage(){later++;throw Error('Must remain unread')}}
 const result=await run(options).then(jobs=>({jobs}),error=>({error}));assert.equal(result.error,reason);assert.equal(later,0)
})
test('synthetic legacy callback diagnostic cannot authorize company zero',async()=>{
 const html='<title>BluSmart tablets</title><meta property="og:title" content="BluSmart Tablets"><p>bluSmart info@blusmart.com Facebook</p>',calls=[]
 const jobs=await run({fetchPage:async url=>{calls.push(url);return url==='https://blusmart.com/careers'?{status:404,url,html:'<p>Missing</p>'}:{status:200,url:HOMEPAGE_URL,html}}})
 const {readInventoryEvidence}=await import('../../scraper-support/utils/inventoryEvidence.js')
 assert.equal(calls.length,3);assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.legacyCallbackDiagnostic,true);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
})
