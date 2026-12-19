import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(await readFile(new URL('./test-data/current-native-20261206.json.gz',import.meta.url))))
const endpoint=packet=>packet.requestBody?new URLSearchParams(packet.requestBody).get('endpoint'):packet.url
const firstDetail='/v1/job-boards/job-posts/32457'
const firstPage='/v1/job-boards/job-posts?page=1&limit=20'
function replay(mutate=()=>{}){
 const packets=new Map(fixture.packets.map(packet=>[endpoint(packet),packet])),calls=[],counts=new Map()
 const fetchImpl=async(url,options={})=>{
  const key=options.method==='POST'?new URLSearchParams(options.body).get('endpoint'):String(url)
  if(options.method==='POST'){
   const params=new URLSearchParams(options.body)
   assert.equal(String(url),'https://www.simform.com/wp-admin/admin-ajax.php')
   assert.equal(params.get('action'),'kula_api_proxy')
   assert.equal(params.get('method'),'GET')
   assert.equal(params.get('data'),'')
   assert.match(key,/^\/v1\/job-boards\/job-posts(?:\?page=\d+&limit=20|\/\d+)$/)
  }
  assert.ok(packets.has(key),'Unrecorded request: '+key)
  const packet=structuredClone(packets.get(key)),number=(counts.get(key)||0)+1
  counts.set(key,number);calls.push(key);mutate(packet,key,number)
  const response=new Response(packet.body,{status:packet.status,headers:packet.headers})
  Object.defineProperty(response,'url',{value:String(url)})
  return response
 }
 return {fetchImpl,fetchText:async url=>(await fetchImpl(url)).text(),calls}
}
const changeJSON=(packet,mutate)=>{const data=JSON.parse(packet.body);mutate(data);packet.body=JSON.stringify(data)}
const options={now:new Date('2026-12-06T00:00:00Z')}

test('current Kula inventory replaces the server-rendered empty placeholder with qualified roles',async()=>{
 const transport=replay(),jobs=await run({...options,...transport})
 assert.ok(jobs.some(job=>job.jobId==='32457'))
 assert.ok(jobs.some(job=>job.jobId==='32458'))
 assert.match(jobs.find(job=>job.jobId==='32457').description,/Required Skills/)
 assert.equal(jobs.find(job=>job.jobId==='32457').postedDate,'2026-08-11T11:45:20.000Z')
 assert.equal(jobs.find(job=>job.jobId==='32457').closingDate,undefined)
 assert.equal(jobs.nativeCollectionEvidence.reportedTotal,42)
 assert.equal(jobs.nativeCollectionEvidence.observedInventoryComplete,true)
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false)
 assert.equal(jobs.nativeCollectionEvidence.browserEquivalent,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.notEqual(readInventoryEvidence(jobs)?.status,'verified-empty')
 assert.ok(transport.calls.includes('/v1/job-boards/job-posts?page=3&limit=20'))
})

test('India office defaults cannot override explicit Canada role locations',async()=>{
 const jobs=await run({...options,...replay()})
 assert.ok(!jobs.some(job=>['34356','57499'].includes(job.jobId)))
 for(const id of ['34356','57499'])assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(row=>row.id===id&&/country.*conflict/.test(row.reason)))
})

test('missing explicit country is held without city or headquarters inference',async()=>{
 const jobs=await run({...options,...replay((packet,key)=>{
  if(key===firstDetail)changeJSON(packet,data=>delete data.data.data.offices[0].country)
  if(key===firstPage)changeJSON(packet,data=>delete data.data.data[0].offices[0].country)
 })})
 assert.ok(!jobs.some(job=>job.jobId==='32457'))
 assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(row=>row.id==='32457'&&/country/.test(row.reason)))
})

test('missing full criteria and invalid dates never become fabricated job fields',async()=>{
 const jobs=await run({...options,...replay((packet,key)=>{
  if(key===firstDetail)changeJSON(packet,data=>data.data.data.description='<p>Apply now</p>')
  if(key==='/v1/job-boards/job-posts/32458')changeJSON(packet,data=>data.data.data.posted_at='unknown')
 })})
 assert.ok(!jobs.some(job=>['32457','32458'].includes(job.jobId)))
 assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(row=>row.id==='32457'&&/criteria/.test(row.reason)))
 assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(row=>row.id==='32458'&&/date/.test(row.reason)))
})

test('changed native client contract is a failure instead of an empty inventory',async()=>{
 await assert.rejects(run({...options,...replay((packet,key)=>{
  if(key.endsWith('/scripts/jobboards.js'))packet.body+='\n// unreviewed contract change\n'
 })}),/client.*contract/i)
})

test('inert publisher declarations cannot authorize the native endpoint',async()=>{
 await assert.rejects(run({...options,...replay((packet,key)=>{
  if(key==='https://www.simform.com/current-openings/')packet.body='<template>'+packet.body+'</template>'
 })}),/publisher|declaration/i)
})

test('native pagination totals and unique IDs must reconcile',async()=>{
 await assert.rejects(run({...options,...replay((packet,key)=>{
  if(key==='/v1/job-boards/job-posts?page=2&limit=20')changeJSON(packet,data=>data.data.data.pop())
 })}),/pagination|count/i)
})

test('a changing closing inventory cannot authorize complete current membership',async()=>{
 await assert.rejects(run({...options,...replay((packet,key,number)=>{
  if(key===firstPage&&number===2)changeJSON(packet,data=>data.data.data[0].title='A different role')
 })}),/changed|reconcil/i)
})

test('wrong detail identity is held and cannot be emitted as the listed role',async()=>{
 const jobs=await run({...options,...replay((packet,key)=>{
  if(key===firstDetail)changeJSON(packet,data=>data.data.data.id=999999)
 })})
 assert.ok(!jobs.some(job=>job.jobId==='32457'||job.jobId==='999999'))
 assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(row=>row.id==='32457'&&/identity/.test(row.reason)))
})

test('a detail bound retains unknown completeness and cleanup holds',async()=>{
 const jobs=await run({...options,...replay(),maxDetails:1})
 assert.equal(jobs.length,1)
 assert.equal(jobs.nativeCollectionEvidence.observedInventoryComplete,true)
 assert.equal(jobs.nativeCollectionEvidence.qualifiedInventoryComplete,false)
 assert.equal(jobs.nativeCollectionEvidence.detailBoundReached,true)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('all held records remain an unavailable inventory, never a verified zero',async()=>{
 const jobs=await run({...options,...replay((packet,key)=>{
  if(/^\/v1\/job-boards\/job-posts\/\d+$/.test(key))changeJSON(packet,data=>data.data.data.description='<p>Coming soon</p>')
 })})
 assert.equal(jobs.length,0)
 assert.equal(jobs.nativeCollectionEvidence.reportedTotal,42)
 assert.equal(readInventoryEvidence(jobs)?.status,'coverage-gap')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('an already-aborted source performs no network reads',async()=>{
 const controller=new AbortController();controller.abort(new Error('user cancellation'))
 const transport=replay()
 await assert.rejects(run({...options,...transport,signal:controller.signal}),/cancellation/)
 assert.equal(transport.calls.length,0)
})

test('registered production entrypoint preserves the native audit and its holds',async()=>{
 const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
 const original=globalThis.fetch,transport=replay();globalThis.fetch=transport.fetchImpl
 try{
  const jobs=await createCatalogScraper(getScraperCatalog().find(provider=>provider.source==='simform')).run(options)
  assert.equal(jobs.length,38)
  assert.equal(jobs.nativeCollectionEvidence.reportedTotal,42)
  assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,4)
  assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
  assert.equal(jobs.emptyOnlyRecruitmentRecovery,undefined)
 }finally{globalThis.fetch=original}
})
