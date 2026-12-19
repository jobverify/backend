import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-cards-20261206.json.gz',import.meta.url))))
const urls=fixture.responses.map(r=>r.requestedUrl),bodies=new Map(fixture.responses.map(r=>[r.requestedUrl,Buffer.from(r.rawBodyBase64,'base64').toString()]))
const replay=(change=(body)=>body)=>{const calls=[];return{calls,fetchText:async url=>{calls.push(url);assert.ok(bodies.has(url),'Unexpected URL '+url);return change(bodies.get(url),url,calls)}}}
test.beforeEach(t=>t.mock.method(globalThis,'fetch',()=>assert.fail('Unexpected live request')))
test('current native all-location tab exposes three full descriptions while countries remain unknown',async()=>{
 const io=replay(),jobs=await run(io),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,0);assert.equal(audit.observedNativeRecords,3);assert.equal(audit.fullCriteriaRecords,3);assert.equal(audit.unknownCountryRecords,3)
 assert.deepEqual(audit.currentDetails.map(r=>r.location),['Cochin','Trivandrum','Trivandrum'])
 assert.match(audit.currentDetails[0].description,/UML, VISIO, Rest APIs, Microservices/)
 assert.match(audit.currentDetails[2].description,/Core Requirements/)
 assert.ok(audit.currentDetails.every(r=>r.postingDate===null&&r.closingDate===null))
 assert.equal(audit.currentDetails[0].nativePostingText,'Posted 11 months ago')
 assert.deepEqual(io.calls,[...urls,urls[0]])
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
})
test('template-only current all-location tab cannot qualify a listing',async()=>{
 const io=replay((body,url)=>url===urls[0]?body.replace('id="pills-all"','hidden id="pills-all"'):body)
 await assert.rejects(run(io),/active|all-location|listing/i)
})
test('hidden required description is held without replacing it with application labels',async()=>{
 const io=replay((body,url)=>url===urls[1]?body.replace('class="job-description"','hidden class="job-description"'):body)
 const jobs=await run(io);assert.equal(jobs.nativeCollectionEvidence.fullCriteriaRecords,2)
 assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(r=>r.sourceUrl===urls[1]&&/description/i.test(r.reason)))
})
test('a changed native detail title is held independently',async()=>{
 const io=replay((body,url)=>url===urls[1]?body.replace('<span class="job-title">','<span class="job-title">Different '):body)
 const jobs=await run(io);assert.equal(jobs.nativeCollectionEvidence.fullCriteriaRecords,2)
 assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(r=>r.sourceUrl===urls[1]&&/title/i.test(r.reason)))
})
test('a changed closing card cannot establish a matching observed inventory',async()=>{
 const io=replay((body,url,calls)=>url===urls[0]&&calls.length>1?body.replaceAll('dotnet-architect-10-years/','dotnet-architect-new/'):body)
 await assert.rejects(run(io),/closing/i)
})
for(const status of [403,429])test('a denied native detail stops all later requests: '+status,async()=>{
 const calls=[],error=Object.assign(Error('HTTP '+status),{status,abortRetries:true})
 await assert.rejects(run({fetchText:async url=>{calls.push(url);if(url===urls[1])throw error;return bodies.get(url)}}),e=>e===error)
 assert.deepEqual(calls,[urls[0],urls[1]])
})
