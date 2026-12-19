import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { run } from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-profile-proof-20261219.json.gz',import.meta.url))))
const API='https://www.quadeye.com/api/zoho-recruit/job-openings'
function exercise(edit=()=>{}){
 const controller=new AbortController(),boundary=Error('Controlled declared current API boundary'),calls=[]
 const pending=run({signal:controller.signal,requestIntervalMs:0,fetchImpl:async(url,init)=>{
  calls.push(url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  if(url===API){controller.abort(boundary);throw boundary}
  const packet=fixture.responses.find(p=>p.requestedURL===url);assert.ok(packet,'Only actual declared public originals')
  const value={...packet,text:Buffer.from(packet.bodyBase64,'base64').toString()};edit(value)
  return Object.defineProperty(new Response(value.text,{status:value.status,headers:value.headers}),'url',{value:value.responseURL})
 }})
 return{pending,boundary,calls}
}
test('current Quadeye full declared carrier and read programme reach only their proven public GET API',async()=>{
 const io=exercise();await assert.rejects(io.pending,error=>error===io.boundary)
 assert.equal(io.calls.at(-1),API)
})
test('current Quadeye changed query code remains rejected before API acquisition',async()=>{
 const io=exercise(value=>{if(value.requestedURL.endsWith('/26_l7sahf59rd.js'))value.text+=';globalThis.unreviewed=true;'})
 await assert.rejects(io.pending,/program|profile/)
 assert.equal(io.calls.includes(API),false)
})
const current=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-collection-20261219.json.gz',import.meta.url))))
function replayCurrent(edit=()=>{}){
 const calls=[]
 return{calls,options:{requestIntervalMs:0,now:()=>current.capturedAt,fetchImpl:async(url,init)=>{
  const packet=current.responses[calls.length];calls.push(url)
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  assert.equal(url,packet?.requestedURL,'Every request consumes its separately captured current response')
  const value={...packet,text:Buffer.from(packet.bodyBase64,'base64').toString()};edit(value,calls.length)
  return Object.defineProperty(new Response(value.text,{status:value.status,headers:value.headers}),'url',{value:value.responseURL})
 }}}
}
test('registered current Quadeye closes all18 native records and retains15 eligible India roles with full criteria',async()=>{
 const io=replayCurrent(),provider=getScraperCatalog().find(row=>row.source==='quadeye')
 const jobs=await createCatalogScraper(provider).run(io.options),assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(jobs.length,15);assert.equal(assessment.eligibleJobs,15)
 assert.ok(jobs.every(job=>job.sourceDetailComplete&&job.country==='India'&&job.jobDescription.length>1000))
 assert.equal(readInventoryEvidence(jobs).reportedTotal,18)
 assert.equal(assessment.runnerOutcome.success,true)
 assert.equal(assessment.inventoryEvidence.status,'complete-inventory')
 assert.equal(jobs.nativeCollectionEvidence.generatedSchemaCountriesUsed,false)
 assert.equal(jobs.nativeCollectionEvidence.generatedSchemaDatesUsed,false)
 assert.equal(jobs.nativeCollectionEvidence.publisherCodeExecuted,false)
 assert.equal(io.calls.length,76);assert.equal(io.calls.length,current.responses.length)
})
test('current Quadeye unrecognized native country remains incomplete despite generated India schema',async()=>{
 const io=replayCurrent(value=>{
  if(!value.requestedURL.startsWith(API))return
  const payload=JSON.parse(value.text)
  for(const row of Array.isArray(payload.data)?payload.data:[payload.data])if(row.id==='26')row.Country='Unreviewed country'
  value.text=JSON.stringify(payload)
 })
 const jobs=await run(io.options)
 assert.equal(jobs.length,14);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
 assert.equal(jobs.nativeCollectionEvidence.countryHolds.length,1)
 assert.equal(io.calls.length,76)
})
test('current Quadeye foreign own-role employer remains a hold with cleanup disabled',async()=>{
 const io=replayCurrent(value=>{if(value.requestedURL.includes('/jobs/26/'))value.text=value.text.replace('"name":"Quadeye","sameAs"','"name":"Other employer","sameAs"')})
 const jobs=await run(io.options)
 assert.equal(jobs.length,14);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
 assert.ok(jobs.nativeCollectionEvidence.criteriaHolds.some(row=>row.id==='26'&&row.reason.includes('employer')))
})
