import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-native-20261206.json.gz',import.meta.url))))
const detail='/positions/4A.570?'
function replay(edit=(_url,body)=>body){
 const counts=new Map(),reads=[]
 return {reads,options:{fetchPage:async url=>{
  const index=counts.get(url)||0;counts.set(url,index+1);reads.push(url)
  const packet=fixture.responses.filter(row=>row.requestedUrl===url)[index]
  assert.ok(packet,'Only a captured response may be replayed '+url+' #'+index)
  return {status:packet.status,url:packet.url,html:edit(url,Buffer.from(packet.bodyBase64,'base64').toString(),index)}
 }}}
}

test('Coralogix full native criteria and closed public census qualify the configured source without application execution',async()=>{
 const io=replay(),jobs=await run(io.options),inventory=readInventoryEvidence(jobs)
 assert.equal(jobs.length,12);assert.ok(jobs.every(job=>job.sourceDetailComplete&&job.sourceScopeComplete&&job.sourceListingComplete))
 assert.equal(inventory.status,'complete-inventory');assert.equal(inventory.reportedTotal,58);assert.equal(inventory.indiaFacetCount,12)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal,null);assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,null)
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,true)
 assert.equal(io.reads.length,33)
})

test('Coralogix still holds native roles missing full requirements',async()=>{
 const io=replay((url,body)=>{if(!url.includes(detail))return body;const row=JSON.parse(body);row.details=row.details.filter(s=>s.name!=='Requirements');return JSON.stringify(row)})
 const jobs=await run(io.options)
 assert.equal(jobs.length,11);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.ok(jobs.nativeCollectionEvidence.failures.some(row=>row.id==='4A.570'&&/requirements/.test(row.reason)))
})

test('Coralogix cannot qualify a native listing with an unknown foreign workplace',async()=>{
 const io=replay((url,body)=>{if(!url.includes('/positions?'))return body;const rows=JSON.parse(body);rows.find(row=>row.location.country==='US').location.country='ZZ';return JSON.stringify(rows)})
 const jobs=await run(io.options)
 assert.equal(jobs.length,12);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('Coralogix final native membership changes retain the scope hold',async()=>{
 const io=replay((url,body,index)=>{if(!url.includes('/positions?')||index!==2)return body;const rows=JSON.parse(body);rows.pop();return JSON.stringify(rows)})
 const jobs=await run(io.options)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.ok(jobs.nativeCollectionEvidence.failures.some(row=>row.phase==='closing-inventory'))
})

test('Coralogix denied native detail preserves its status and aborts retries before another origin read',async()=>{
 const io=replay(),original=io.options.fetchPage
 io.options.fetchPage=async url=>{
  const packet=await original(url)
  return url.includes(detail)?{...packet,status:403,headers:{'cf-mitigated':'challenge'},html:'<title>Just a moment...</title>'}:packet
 }
 await assert.rejects(run(io.options),error=>error.status===403&&error.abortRetries===true&&error.failureKind==='blocked_or_access_denied'&&error.originalResponse.headers['cf-mitigated']==='challenge')
 assert.equal(io.reads.length,5)
})
