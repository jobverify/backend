import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/discovery-20261218.json.gz',import.meta.url))))
const packets=new Map(fixture.packets.map(packet=>[packet.requestedUrl,packet]))
const now=()=> '2026-12-18T22:00:00.000Z'
const response=(packet,body=Buffer.from(packet.bodyBase64,'base64'))=>{
 const result=new Response(body,{status:packet.status,headers:packet.headers})
 Object.defineProperty(result,'url',{value:packet.responseUrl??packet.finalUrl??packet.requestedUrl})
 return result
}
test('registered Amantra entry reads the current five native roles with complete published criteria and limited scope',async()=>{
 const calls=[],fetchImpl=async url=>{calls.push(url);assert.ok(packets.has(url),'Only original declared public URLs may be read');return response(packets.get(url))}
 const original=globalThis.fetch
 globalThis.fetch=fetchImpl
 let jobs
 try{jobs=await run({fetchImpl,now})}finally{globalThis.fetch=original}
 assert.equal(jobs.length,5)
 assert.equal(new Set(jobs.map(job=>job.jobId)).size,5)
 assert.equal(jobs.filter(job=>job.countryEvidence?.basis==='explicit-native-country').length,1)
 assert.equal(jobs.filter(job=>job.countryEvidence?.basis==='exact-native-indian-city').length,4)
 for(const job of jobs){
  assert.equal(job.country,'India')
  assert.ok(job.sourceDescription.includes('Responsibilities'))
  assert.ok(job.sourceDescription.includes('Requirements'))
  assert.ok(job.sourceDescription.includes('How to Apply'))
  assert.ok(job.sourceNativeRole.query.where)
  assert.equal(job.applyUrl,'mailto:careers@amantra.ai')
  assert.equal(job.sourceScopeComplete,false)
  assert.equal(job.lifecycleCleanupAllowed,false)
  assert.equal(job.postingDate,job.title==='QA Manual'?'2026-02-12':null)
 }
 assert.equal(jobs.nativeCollectionEvidence.declaredBoardComplete,true)
 assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal,null)
 assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,null)
 assert.deepEqual(jobs.nativeCollectionEvidence.unadvertisedIndexPaths,['/careers/hr-executive'])
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(calls.length,28)
})

test('a changed closing criteria page holds that role and preserves four healthy siblings and original evidence',async()=>{
 const seen=new Map(),fetchImpl=async url=>{
  const packet=packets.get(url);assert.ok(packet);const count=(seen.get(url)??0)+1;seen.set(url,count)
  let body=Buffer.from(packet.bodyBase64,'base64').toString('utf8')
  if(url.endsWith('/qa-manual')&&count===2){const anchor='data-framer-name="Requirements" data-framer-component-type="RichTextContainer" style="transform:none">';assert.ok(body.includes(anchor));body=body.replace(anchor,anchor+'<img src="/additional-native-requirements.png">')}
  return response(packet,body)
 }
 const jobs=await run({fetchImpl,now})
 assert.equal(jobs.length,4);assert.ok(jobs.every(job=>job.title!=='QA Manual'))
 assert.equal(jobs.nativeCollectionEvidence.declaredBoardComplete,false)
 assert.equal(jobs.nativeCollectionEvidence.observedRecordCount,5)
 const original=jobs.nativeCollectionEvidence.details.find(item=>item.url.endsWith('/qa-manual')&&item.phase==='opening')
 const held=jobs.nativeCollectionEvidence.details.find(item=>item.url.endsWith('/qa-manual')&&item.phase==='closing')
 assert.equal(original.qualified,true);assert.equal(held.qualified,false)
 assert.ok(held.rawHTML.includes('additional-native-requirements.png'))
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('one-role limit fetches only the advertised subset and retains the larger incomplete observation',async()=>{
 const calls=[],jobs=await run({maxJobs:1,now,fetchImpl:async url=>{calls.push(url);assert.ok(packets.has(url));return response(packets.get(url))}})
 assert.equal(jobs.length,1);assert.equal(calls.length,20)
 assert.equal(jobs.nativeCollectionEvidence.observedRecordCount,5)
 assert.equal(jobs.nativeCollectionEvidence.declaredBoardComplete,false)
 assert.equal(calls.filter(url=>url.includes('/careers/')).length,2)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('unreviewed current program bytes stop before any detail acquisitions',async()=>{
 const calls=[]
 await assert.rejects(run({now,fetchImpl:async url=>{
  calls.push(url);assert.ok(packets.has(url));const packet=packets.get(url)
  return response(packet,Buffer.from(packet.bodyBase64,'base64').toString('utf8')+(url.endsWith('.mjs')?'\n/* changed publication */':''))
 }}),/native client changed/)
 assert.equal(calls.length,3);assert.equal(calls.filter(url=>url.includes('/careers/')).length,0)
})
