import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {run,createIronMountainIndiaScraper} from './script.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url))))
const originals=new Map(fixture.responses.map(packet=>[packet.url,packet]))
const makeResponse=packet=>{
 const response=new Response(Buffer.from(packet.bodyBase64,'base64'),{status:packet.status,headers:packet.headers})
 Object.defineProperties(response,{url:{value:packet.finalURL},redirected:{value:packet.redirected}})
 return response
}
test('current public entry recovers six complete native India descriptions with all fourteen observations and cleanup hold',async()=>{
 const oldFetch=globalThis.fetch,requests=[]
 globalThis.fetch=async(url,init)=>{
  requests.push({url,init});assert.ok(originals.has(url),'Uncaptured request forbidden: '+url)
  return makeResponse(originals.get(url))
 }
 try{
  const jobs=await run({requestIntervalMs:0,now:()=> '2026-12-19T08:35:00.000Z'})
  assert.equal(jobs.length,6)
  assert.equal(jobs.nativeCollectionEvidence.observations.length,14)
  assert.equal(jobs.nativeCollectionEvidence.observations.filter(item=>item.qualified).length,6)
  assert.equal(requests.length,48)
  assert.equal(readInventoryEvidence(jobs).listingComplete,false)
  assert.equal(readInventoryEvidence(jobs).reportedTotal,null)
  assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
  for(const job of jobs){
   assert.equal(job.country,'India');assert.equal(job.postingDate,null)
   assert.equal(job.sourceApplicationQualificationComplete,false)
   assert.equal(job.sourceRenderedCriteriaComplete,false)
   assert.equal(job.jobDescription,job.sourceNativeDetail.html_description)
   assert.ok(job.jobDescription.length>2000)
  }
  for(const {init} of requests){assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')}
 }finally{globalThis.fetch=oldFetch}
})
test('factory full-response transport derives the same current publisher route without a fixture-date switch',async()=>{
 const requested=[],oldFetch=globalThis.fetch
 const acquire=async(url)=>{requested.push(url);assert.ok(originals.has(url));return makeResponse(originals.get(url))}
 globalThis.fetch=acquire
 try{
 const scraper=createIronMountainIndiaScraper({requestIntervalMs:0,now:()=> '2026-12-19T08:35:00.000Z',maxJobs:1})
 const jobs=await scraper.run({fetchImpl:acquire})
 assert.equal(jobs.length,1);assert.equal(requested.length,28)
 assert.equal(jobs.nativeCollectionEvidence.observations.length,14)
 }finally{globalThis.fetch=oldFetch}
})
