import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {analyzePublishableJobs} from '../../scraper-support/utils/publishableJobMetrics.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-inventory-20261206.json.gz',import.meta.url))))
const clock=fixture.capturedAt
const replay=(change=()=>{},execute=run,options={})=>{
 const responses=new Map(fixture.responses.map(row=>[row.requestedUrl,row]))
 const calls=new Map()
 const read=(url,json=false)=>{
  const row=responses.get(url)
  assert.ok(row,'Unexpected network request: '+url)
  assert.equal(row.status,200)
  const count=(calls.get(url)||0)+1;calls.set(url,count)
  let value=Buffer.from(row.rawBodyBase64,'base64').toString('utf8')
  if(json)value=JSON.parse(value)
  return change({url,count,json,value})??value
 }
 return execute({...options,fetchText:async url=>read(url),fetchJson:async url=>read(url,true),now:()=>clock})
}
const complete=jobs=>readInventoryEvidence(jobs)?.listingComplete===true
test('current Discord three-board inventory proves 45 foreign roles and zero India roles',async()=>{
 const jobs=await replay()
 assert.equal(jobs.length,45)
 assert.equal(readInventoryEvidence(jobs)?.status,'complete-inventory')
 assert.equal(readInventoryEvidence(jobs)?.reportedTotal,45)
 assert.equal(readInventoryEvidence(jobs)?.indiaFacetCount,0)
 assert.equal(readInventoryEvidence(jobs)?.lifecycleCleanupAllowed,false)
 assert.equal(jobs.nativeCollectionEvidence?.closingCensusMatched,true)
 assert.ok(jobs.every(job=>job.country&&job.country!=='India'))
})
test('registered Discord metadata retains complete configured India scope with cleanup disabled',async()=>{
 const provider=getScraperCatalog().find(row=>row.source==='discord')
 const jobs=await replay(()=>{},options=>createCatalogScraper(provider).run(options))
 const metrics=analyzePublishableJobs(jobs,{now:new Date(clock)})
 assert.equal(metrics.indiaJobs.length,0)
 assert.equal(readInventoryEvidence(jobs)?.indiaFacetCount,0)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(jobs.nativeCollectionEvidence?.globalJobCount,45)
 assert.equal(jobs.nativeCollectionEvidence?.companyGlobalTotal,null)
})
for(const [name,change] of [
 ['partial board total',({json,value})=>{if(json)value.meta.total++}],
 ['duplicate cross-board record',({json,url,value})=>{if(json&&url.includes('/discordinternational/'))value.jobs[0].id=8945798002}],
 ['unknown primary country',({json,value})=>{if(json&&value.jobs.length)value.jobs[0].location.name='Unspecified'}],
 ['unknown office country',({json,value})=>{if(json&&value.jobs.length)value.jobs[0].offices[0].location='Undisclosed'}],
 ['India in a secondary office',({json,value})=>{if(json&&value.jobs.length)value.jobs[0].offices.push({id:999,name:'India',location:'Bengaluru, India'})}],
 ['unknown extra geography',({json,value})=>{if(json&&value.jobs.length)value.jobs[0].region='Unspecified'}],
 ['changed closing board',({json,count,value})=>{if(json&&count===2&&value.jobs.length)value.jobs[0].updated_at='2026-12-06T00:00:00Z'}],
 ['fetch script has an added board filter',({json,url,value})=>!json&&url.includes('/webflow-scripts/careers')?value.replace('DISCORD_JOB_BOARDS.map','DISCORD_JOB_BOARDS.filter(x=>x!=="internationaleor").map'):undefined],
])test('Discord does not certify zero India for '+name,async()=>{
 const jobs=await replay(change)
 assert.equal(complete(jobs),false)
})
test('Discord capped output cannot certify a complete inventory',async()=>{
 const jobs=await replay(()=>{},run,{maxJobs:1})
 assert.equal(jobs.length,1)
 assert.equal(complete(jobs),false)
})
