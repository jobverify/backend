import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
globalThis.fetch=async()=>{throw Error('Current Capovex checks forbid network')}
const {run,HOMEPAGE_URL}=await import('./script.js')
const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
const {readInventoryEvidence}=await import('../../scraper-support/utils/inventoryEvidence.js')
const {assessSoftFailureAcquisition}=await import('../../scripts/softFailureAssessment20261113.mjs')
const load=name=>JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/'+name+'-20261220.json.gz',import.meta.url)))),packets=['homepage','module','css'].map(load),provider=getScraperCatalog().find(p=>p.source==='capovex')
function install(t,{edit=(body)=>body,status=200}={}){
 const calls=[];let deniedReads=0,cancels=0
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  url=String(url);calls.push({url,method:init.method,redirect:init.redirect,credentials:init.credentials});assert(calls.length<=4,'No guessed/generic routes')
  if(status!==200)return{status,url,headers:new Headers({'content-type':'text/html'}),body:{getReader(){deniedReads++;throw Error('Denied entity unread')},cancel(){cancels++}}}
  const p=packets.find(p=>p.request.url===url);assert(p,'Only literal declared firstparty resources')
  return Object.defineProperty(new Response(edit(Buffer.from(p.bodyBase64,'base64').toString(),url,calls.length),{headers:p.headers}),'url',{value:url})
 })
 return{calls,get deniedReads(){return deniedReads},get cancels(){return cancels}}
}
test('DEFAULT registered reads exact current declared resources and holds company inventory',async t=>{
 const io=install(t),jobs=await createCatalogScraper(provider).run(),audit=jobs.nativeCollectionEvidence
 assert.deepEqual(io.calls.map(c=>c.url),[...packets.map(p=>p.request.url),HOMEPAGE_URL]);assert(io.calls.every(c=>c.method==='GET'&&c.redirect==='manual'&&c.credentials==='omit'))
 assert.equal(jobs.length,0);assert.equal(audit.rawDocuments.length,4);assert.equal(audit.rawDocuments[1].text,Buffer.from(packets[1].bodyBase64,'base64').toString())
 assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.browserActivationVerified,false);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
 assert.equal(assessSoftFailureAcquisition(provider,jobs).cleanupOptions.replaceExisting,false)
})
for(const status of[401,403,429])test(`synthetic current${status} stays terminal before entity and generic recovery`,async t=>{
 const io=install(t,{status}),result=await createCatalogScraper(provider).run().then(jobs=>({jobs}),error=>({error}))
 assert.equal(result.error.httpStatus,status);assert.equal(io.calls.length,1);assert.equal(io.deniedReads,0);assert.equal(io.cancels,1);assert.equal(result.error.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
})
test('current and rejected raw content is retained before validation',async t=>{
 const io=install(t,{edit:body=>body.replace('Capovex International','Unreviewed publisher')}),result=await run().then(jobs=>({jobs}),error=>({error}))
 assert.equal(io.calls.length,1);assert.match(result.error.nativeCollectionEvidence.rawDocuments[0].text,/Unreviewed publisher/)
})
test('closing drift remains held with complete rejected document',async t=>{
 const io=install(t,{edit:(body,url,n)=>n===4?body.replace('Capovex International','Closing changed'):body}),result=await run().then(jobs=>({jobs}),error=>({error}))
 assert.equal(io.calls.length,4);assert.match(result.error.nativeCollectionEvidence.rawDocuments.at(-1).text,/Closing changed/)
})
test('explicit recovery cannot replace a current document failure',async t=>{
 const io=install(t,{edit:body=>body.replace('Capovex International','Unreviewed publisher')});let recovery=0
 await assert.rejects(createCatalogScraper(provider).run({softFailureRecovery:{fetchImpl:async()=>{recovery++;throw Error('Alternate forbidden')}}}))
 assert.equal(io.calls.length,1);assert.equal(recovery,0)
})
for(const reason of[null,0,Object.freeze({caller:'Capovex'})])test(`caller identity stops later getters ${String(reason)}`,async()=>{
 const caller=new AbortController();let later=0
 const result=await run({signal:caller.signal,get fetchText(){caller.abort(reason);return undefined},get fetchPage(){later++;throw Error('Unread later getter')}}).then(jobs=>({jobs}),error=>({error}));assert.equal(result.error,reason);assert.equal(later,0)
})
test('legacy text-only callback cannot trigger a native default page request',async t=>{
 let requests=0;t.mock.method(globalThis,'fetch',async()=>{requests++;throw Error('Native fallback forbidden')})
 await assert.rejects(run({fetchText:async()=>''}));assert.equal(requests,0)
})
