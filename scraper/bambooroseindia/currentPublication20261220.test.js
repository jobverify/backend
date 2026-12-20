import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
globalThis.fetch=async()=>{throw Error('Offline current publication tests forbid network')}
const {run,CAREER_PAGE_URL,HOMEPAGE_URL,LINKEDIN_JOBS_URL}=await import('./script.js')
const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
const {readInventoryEvidence}=await import('../../scraper-support/utils/inventoryEvidence.js')
const {assessSoftFailureAcquisition}=await import('../../scripts/softFailureAssessment20261113.mjs')
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-discovery-20261220.json.gz',import.meta.url)))),provider=getScraperCatalog().find(p=>p.source==='bambooroseindia')
function install(t,status=403,edit=text=>text){
 const calls=[];let deniedReads=0,cancels=0
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  calls.push({url:String(url),method:init.method,redirect:init.redirect,credentials:init.credentials})
  if(String(url)===LINKEDIN_JOBS_URL){if(status===200)return Object.defineProperties(new Response('<html><title>SYNTHETIC unqualified listing</title></html>',{headers:{'content-type':'text/html'}}),{url:{value:String(url)},redirected:{value:false}});return{url:String(url),status,redirected:false,headers:new Headers({'content-type':'text/html'}),body:{getReader(){deniedReads++;throw Error('Denied body must remain unread')},cancel(){cancels++}}}}
  const p=fixture.packets.find(p=>p.request.url===String(url));assert(p,'Only current declared corporate URLs')
  return Object.defineProperties(new Response(edit(Buffer.from(p.bodyBase64,'base64').toString(),String(url)),{status:200,headers:p.headers}),{url:{value:String(url)},redirected:{value:false}})
 })
 return{calls,get deniedReads(){return deniedReads},get cancels(){return cancels}}
}
for(const status of[401,403,429])test(`current registered physical${status} retains corporate context and stops before reading denied listing`,async t=>{
 const io=install(t,status),result=await createCatalogScraper(provider).run({requestIntervalMs:0,fetchImpl:(...a)=>fetch(...a)}).then(jobs=>({jobs}),error=>({error}))
 assert.deepEqual(io.calls.map(c=>c.url),[CAREER_PAGE_URL,HOMEPAGE_URL,LINKEDIN_JOBS_URL]);assert(io.calls.every(c=>c.method==='GET'&&c.redirect==='manual'&&c.credentials==='omit'))
 assert.equal(io.deniedReads,0);assert.equal(io.cancels,1);assert.equal(result.error.status??result.error.statusCode??result.error.httpStatus,status)
 assert.equal(result.error.nativeCollectionEvidence.originalCorporateDocuments.length,2);assert.equal(result.error.nativeCollectionEvidence.companyIndiaTotal,null);assert.equal(result.error.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
})
test('actual DEFAULT registered entry stops at one declared denial without recovery or injected transport',async t=>{
 const io=install(t),result=await createCatalogScraper(provider).run().then(jobs=>({jobs}),error=>({error}))
 assert.deepEqual(io.calls.map(c=>c.url),[CAREER_PAGE_URL,HOMEPAGE_URL,LINKEDIN_JOBS_URL]);assert.equal(io.deniedReads,0);assert.equal(result.error.status??result.error.statusCode??result.error.httpStatus,403)
})
test('unknown successful listing remains partial and does not promote India testimonial or company zero',async t=>{
 const io=install(t,200),jobs=await run({requestIntervalMs:0,fetchImpl:(...a)=>fetch(...a)})
 assert.equal(io.calls.length,3);assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.rawHandoffBody!==null,true)
 assert.equal(jobs.nativeCollectionEvidence.qualifiedIndiaJobs,null)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(assessSoftFailureAcquisition(provider,jobs).cleanupOptions.replaceExisting,false)
})
test('current corporate document drift stops before external handoff',async t=>{
 const io=install(t,403,(text,url)=>url===CAREER_PAGE_URL?text.replace('Careers - Bamboo Rose','Unreviewed Careers - Bamboo Rose'):text)
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:(...a)=>fetch(...a)}),/current|document/i);assert.equal(io.calls.length,1)
})
test('DEFAULT registered rejection does not start generic alternate acquisition',async t=>{
 const caller=new AbortController(),stop=Object.freeze({unexpectedRecovery:true});let calls=0
 t.mock.method(globalThis,'fetch',async(url)=>{
  calls++;if(calls>1){caller.abort(stop);throw stop}
  assert.equal(String(url),CAREER_PAGE_URL)
  const p=fixture.packets[0],text=Buffer.from(p.bodyBase64,'base64').toString().replace('Careers - Bamboo Rose','Unreviewed Careers - Bamboo Rose')
  return Object.defineProperties(new Response(text,{headers:p.headers}),{url:{value:String(url)},redirected:{value:false}})
 })
 const result=await createCatalogScraper(provider).run({signal:caller.signal}).then(jobs=>({jobs}),error=>({error}))
 assert.equal(calls,1);assert.notEqual(result.error,stop);assert.match(result.error.message,/current|document/i)
})
for(const reason of[null,Object.freeze({caller:'bamboo'})])test(`caller cancellation precedes native acquisition ${String(reason)}`,async()=>{
 const caller=new AbortController();caller.abort(reason)
 const result=await run({signal:caller.signal}).then(jobs=>({jobs}),error=>({error}));assert.equal(result.error,reason)
})

test('explicit recovery transport cannot replace current document rejection',async t=>{
 const io=install(t,403,text=>text.replace('Careers - Bamboo Rose','Unreviewed Careers - Bamboo Rose'));let recoveryReads=0
 await assert.rejects(createCatalogScraper(provider).run({softFailureRecovery:{fetchImpl:async()=>{recoveryReads++;throw Error('No recovery authorized')}}}),/current|document/i)
 assert.equal(io.calls.length,1);assert.equal(recoveryReads,0)
})

test('captured caller abort stops later transport option getters',async()=>{
 const caller=new AbortController(),reason=Object.freeze({caller:'option-boundary'});let later=0
 const options={signal:caller.signal,get fetchText(){caller.abort(reason);return undefined},get fetchPage(){later++;throw Error('Later getter must remain unread')}}
 const result=await run(options).then(jobs=>({jobs}),error=>({error}));assert.equal(result.error,reason);assert.equal(later,0)
})
