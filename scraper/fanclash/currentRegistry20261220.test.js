import fs from'node:fs'
import{gunzipSync}from'node:zlib'
import assert from'node:assert/strict'
import test from'node:test'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const receipt=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-redirect20261220.json.gz',import.meta.url)))).receipt
const{getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js'),provider=getScraperCatalog().find(p=>p.source==='fanclash')
test('The registered Fanclash source retains coverage after the genuine redirect without recovery or entity read',async t=>{
 let requests=0,bodyReads=0,dispose=0,recovery=0
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  requests++
  assert.equal(url,receipt.url)
  assert.equal(init.redirect,'manual')
  assert.equal(init.credentials,'omit')
  return {url,status:receipt.status,headers:new Headers(receipt.headers),body:{
   getReader(){bodyReads++;throw Error('No entity read')},cancel(){dispose++;return Promise.resolve()},
  }}
 })
 const jobs=await createCatalogScraper(provider).run({softFailureRecovery:{fetchPage:async()=>{recovery++;throw Error('Forbidden generic recovery')}}})
 assert.deepEqual(jobs,[])
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
 assert.equal(jobs.nativeCollectionEvidence.receipts[0].status,302)
 assert.equal(requests,1)
 assert.equal(bodyReads,0)
 assert.equal(dispose,1)
 assert.equal(recovery,0)
 assert.equal(provider.authoritativeCurrentPublication,true)
 assert.equal(provider.scraperRetryAttempts,1)
 assert.equal(provider.parkedDomainRedirectUrl,null)
 assert.deepEqual(provider.checked404RouteUrls,[])
 assert.equal(provider.companyGlobalTotal,null)
})
test('Unknown newly accessible employer body is preserved without opening native links or explicit recovery',async()=>{let calls=0,recovery=0;const html='<h1>Current jobs</h1><a href="https://jobs.example/new/42">Read complete mandatory criteria</a>';await assert.rejects(createCatalogScraper(provider).run({requestIntervalMs:0,fetchImpl:async url=>{calls++;return Object.defineProperty(new Response(html,{headers:{'content-type':'text/html'}}),'url',{value:url})},softFailureRecovery:{fetchPage:async()=>{recovery++;throw Error('No recovery')}}}),e=>e.nativeCollectionEvidence.originalHomepageHTML===html&&e.lifecycleCleanupAllowed===false);assert.equal(calls,1);assert.equal(recovery,0)})
