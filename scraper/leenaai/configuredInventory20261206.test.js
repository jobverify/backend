import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {readInventoryEvidence, sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/deployment-20261206/native-capture.json.gz',import.meta.url))))
const feed='https://bots.leena.ai/api/website/careers/jobs'
const detail='/api/v2/accounts/leena-ai/jobs/34C41A27A6'
function replay(edit=(_url,body)=>body){
 const counts=new Map(),reads=[]
 return {reads,options:{fetchImpl:async(url,init)=>{
  const index=counts.get(url)||0;counts.set(url,index+1);reads.push(url)
  const packet=fixture.responses.filter(row=>row.requestedUrl===url)[index]
  assert.ok(packet,'Only a captured response may be replayed '+url+' #'+index)
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  return Object.defineProperty(new Response(edit(url,packet.body,index),{status:packet.status,headers:packet.headers}),'url',{value:packet.url})
 }}}
}

test('the configured Leena public feed is complete after all native India details and closing membership',async()=>{
 const io=replay(),jobs=await run(io.options),inventory=readInventoryEvidence(jobs)
 assert.equal(jobs.length,3)
 assert.ok(jobs.every(job=>job.sourceDetailComplete&&job.sourceScopeComplete&&job.sourceListingComplete))
 assert.equal(inventory.status,'complete-inventory');assert.equal(inventory.reportedTotal,7);assert.equal(inventory.indiaFacetCount,3)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(io.reads.at(-1),feed,'membership is rechecked after the final detail')
 assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal,null);assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,null)
 assert.equal(jobs.nativeCollectionEvidence.configuredBoardInventoryComplete,true)
})

test('a native criteria hold keeps the configured Leena inventory partial',async()=>{
 const io=replay((url,body)=>{if(!url.endsWith(detail))return body;const row=JSON.parse(body);row.description='';return JSON.stringify(row)})
 const jobs=await run(io.options)
 assert.equal(jobs.length,2);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
 assert.equal(jobs.nativeCollectionEvidence.heldCount,1);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('the configured Leena census cannot ignore a foreign-row country contradiction',async()=>{
 const io=replay((url,body)=>{if(url!==feed)return body;const value=JSON.parse(body);value.jobs.find(row=>row.countryCode==='US').countryCode='IN';return JSON.stringify(value)})
 await assert.rejects(run(io.options),/country pair contradicts/)
})

test('Leena closing membership drift after native details prevents complete inventory',async()=>{
 const io=replay((url,body,index)=>{if(url!==feed||index!==1)return body;const value=JSON.parse(body);value.jobs.pop();return JSON.stringify(value)})
 await assert.rejects(run(io.options),/business inventory changed/)
 assert.equal(io.reads.at(-1),feed)
 assert.equal(io.reads.filter(url=>url.includes('/api/v2/')).length,6,'all details precede the closing inventory')
})
