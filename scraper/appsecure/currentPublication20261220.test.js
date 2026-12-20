import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
globalThis.fetch=async()=>{throw Error('Offline AppSecure current tests forbid network')}
const {run,createAppSecureScraper}=await import('./script.js')
const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
const {readInventoryEvidence}=await import('../../scraper-support/utils/inventoryEvidence.js')
const {readSourceObservationEvidence}=await import('../../scraper-support/utils/sourceObservationEvidence.js')
const {assessSoftFailureAcquisition}=await import('../../scripts/softFailureAssessment20261113.mjs')
const load=name=>JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/'+name+'-20261220.json.gz',import.meta.url))))
const redirect=load('configured'),canonical=load('canonical'),ABOUT=redirect.request.url,CANONICAL=canonical.request.url,EMPLOYER='https://www.linkedin.com/company/appsecure-security/'
const provider=getScraperCatalog().find(p=>p.source==='appsecure')
function install(t,{status=403,edit=(html)=>html,location='/about/'}={}){
 const calls=[];let deniedReads=0,cancels=0
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  url=String(url);calls.push({url,method:init.method,redirect:init.redirect,credentials:init.credentials});assert(calls.length<=5,'No guessed/recovery routes')
  if(url===ABOUT)return{status:308,url,headers:new Headers({...redirect.headers,location}),body:{getReader(){throw Error('Redirect entity remains unread')},cancel(){cancels++}}}
  if(url===CANONICAL)return Object.defineProperty(new Response(edit(Buffer.from(canonical.bodyBase64,'base64').toString(),calls.length),{headers:canonical.headers}),'url',{value:url})
  assert.equal(url,EMPLOYER,'Only literal current employer link is admitted')
  if(status===200)return Object.defineProperty(new Response('<html><title>SYNTHETIC unreviewed employer</title><body>Unqualified publication</body></html>',{headers:{'content-type':'text/html'}}),'url',{value:url})
  return{status,url,headers:new Headers({'content-type':'text/html'}),body:{getReader(){deniedReads++;throw Error('Denied entity remains unread')},cancel(){cancels++}}}
 })
 return{calls,get deniedReads(){return deniedReads},get cancels(){return cancels}}
}
for(const status of[401,403,429])test(`configured current308 follows only declaredHTTPS canonical; synthetic employer${status} stops DEFAULT registered source`,async t=>{
 const io=install(t,{status}),result=await createCatalogScraper(provider).run().then(jobs=>({jobs}),error=>({error}))
 assert.deepEqual(io.calls.map(c=>c.url),[ABOUT,CANONICAL,EMPLOYER]);assert(io.calls.every(c=>c.method==='GET'&&c.redirect==='manual'&&c.credentials==='omit'))
 assert.equal(result.error.httpStatus,status);assert.equal(io.deniedReads,0);assert.equal(io.cancels,2)
 const audit=result.error.nativeCollectionEvidence;assert.equal(audit.rawDocuments[0].html,Buffer.from(canonical.bodyBase64,'base64').toString());assert.equal(audit.hiringObservations[0].country,null)
 assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.lifecycleCleanupAllowed,false)
})
test('healthy synthetic native document stays raw/unqualified and current corporate closing is checked',async t=>{
 const io=install(t,{status:200}),jobs=await createCatalogScraper(provider).run()
 assert.deepEqual(io.calls.map(c=>c.url),[ABOUT,CANONICAL,EMPLOYER,ABOUT,CANONICAL]);assert.equal(jobs.length,0)
 assert.equal(jobs.nativeCollectionEvidence.rawDocuments.length,3);assert.equal(jobs.nativeCollectionEvidence.browserActivationVerified,false)
 assert.equal(readSourceObservationEvidence(jobs,'appsecure').observedRecordCount,1);assert.equal(readSourceObservationEvidence(jobs,'appsecure').observedVacancyCount,0)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(assessSoftFailureAcquisition(provider,jobs).cleanupOptions.replaceExisting,false)
})
test('changed current document is retained before identity rejection and before employer fetch',async t=>{
 const io=install(t,{edit:html=>html.replace('About AppSecure:','Unreviewed AppSecure:')}),result=await run().then(jobs=>({jobs}),error=>({error}))
 assert.equal(io.calls.length,2);assert.match(result.error.nativeCollectionEvidence.rawDocuments[0].html,/Unreviewed AppSecure:/)
})
test('unreviewed redirect Location is retained without following',async t=>{
 const io=install(t,{location:'https://other.example/about/'}),result=await run().then(jobs=>({jobs}),error=>({error}))
 assert.equal(io.calls.length,1);assert.equal(result.error.nativeCollectionEvidence.receipts[0].headers.location,'https://other.example/about/')
})
test('closing document drift keeps rejected raw HTML and source hold',async t=>{
 const io=install(t,{status:200,edit:(html,n)=>n===5?html.replace('About AppSecure:','Changed closing AppSecure:'):html}),result=await run().then(jobs=>({jobs}),error=>({error}))
 assert.equal(io.calls.length,5);assert.match(result.error.nativeCollectionEvidence.rawDocuments.at(-1).html,/Changed closing AppSecure:/);assert.equal(result.error.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
})
for(const reason of[null,0,Object.freeze({caller:'current-AppSecure'})])test(`captured caller stops later supported getters ${String(reason)}`,async()=>{
 const caller=new AbortController();let later=0
 const options={signal:caller.signal,get fetchImpl(){caller.abort(reason);return undefined},get now(){later++;throw Error('Later getter remains unread')}}
 const result=await createAppSecureScraper().run(options).then(jobs=>({jobs}),error=>({error}));assert.equal(result.error,reason);assert.equal(later,0)
})
test('entry clock starts before aggregate-budget getter and stops later options',async()=>{
 let later=0
 const options={get timeoutMs(){Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,15);return 1},get sourceTimeoutMs(){later++;throw Error('Budget must already be checked')}}
 const result=await run(options).then(jobs=>({jobs}),error=>({error}));assert.equal(result.error.name,'TimeoutError');assert.equal(later,0)
})
