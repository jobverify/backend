import assert from'node:assert/strict'
import test from'node:test'
import{readFileSync}from'node:fs'
import{gunzipSync}from'node:zlib'
import{runCurrentGatiInventory}from'./nativeInventory.js'
import{getScraperCatalog,createCatalogScraper}from'../../scraper-support/providers/index.js'
const load=name=>JSON.parse(gunzipSync(readFileSync(new URL('./test-inputs/'+name+'.json.gz',import.meta.url))))
const current=load('current-deployment-20261219'),previous=load('current-declared-client-20261129'),origin='https://allcargologistics.darwinbox.in',client=origin+'/ms/candidatev2/main.5415e727b50901be.js',config=origin+'/ms/candidateapi/getCompanyConfig?is_preview=false&companyId=main'
function replay(edit=(_url,body)=>body){const reads=[],stop=Object.freeze({unobservedConfiguration:true});return{reads,stop,fetchImpl:async(url,init)=>{
 reads.push(url);assert.equal(init.method,'GET');if(url===config)throw stop
 const captured=current.packets.find(p=>p.url===url),old=previous.responses.find(p=>p.url===url)
 const p=captured??old;assert.ok(p,'Only retained public prefix resources '+url)
 const shell=url===origin+'/ms/candidatev2/main/careers/allJobs'?current.packets.find(p=>p.url.endsWith('/careers/home')):p
 const body=Buffer.from(shell.bodyBase64,'base64').toString(),headers=old?.headers??p.headers
 return Object.defineProperty(new Response(edit(url,body),{status:p.status,headers}),'url',{value:p.responseURL??p.finalUrl})
}}}
test('Gati current exact reviewed client reaches configuration without inventing an inventory',async()=>{
 const io=replay();await assert.rejects(runCurrentGatiInventory({fetchImpl:io.fetchImpl}),error=>error===io.stop)
 assert.equal(io.reads.filter(url=>url===client).length,1);assert.equal(io.reads.at(-1),config)
})
test('Gati current client byte changes still stop before configuration',async()=>{
 const io=replay((url,body)=>url===client?body+'/* unreviewed current client */':body)
 await assert.rejects(runCurrentGatiInventory({fetchImpl:io.fetchImpl}),/client executable bytes changed/)
 assert.equal(io.reads.includes(config),false)
})
test('Gati authentic current registered denial is terminal with no complete or cleanup claim',async()=>{
 const fixture=load('current-denial-20261219'),reads=[]
 await assert.rejects(createCatalogScraper(getScraperCatalog().find(p=>p.source==='gati')).run({fetchImpl:async(url,init)=>{
  const p=fixture.packets[reads.length];assert.ok(p,'No read after the captured denial');assert.equal(url,p.url);assert.equal(init.method,p.method);reads.push(url)
  // Public session values are not retained. This explicit offline value only
  // exercises cookie transport; every complete response body is authentic.
  const headers={...p.headers,...(p.anonymousCookieNames?.length?{'set-cookie':p.anonymousCookieNames.map(name=>name+'=offline-public-fixture; Path=/').join(', ')}:{})}
  return Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers}),'url',{value:p.responseURL??p.url})
 }}),error=>{assert.equal(error.status,403);assert.equal(error.abortRetries,true);assert.equal(error.failureKind,'blocked_or_access_denied');assert.equal(error.inventoryEvidence.listingComplete,false);assert.equal(error.lifecycleCleanupAllowed,false);return true})
 assert.equal(reads.length,8);assert.equal(reads.at(-1),config)
})
