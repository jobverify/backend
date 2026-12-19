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
test('current eleven native cards retain complete criteria and the published application anchor',async()=>{
 const io=replay(),jobs=await run(io),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,11);assert.equal(audit.observedNativeRecords,11);assert.equal(audit.fullCriteriaRecords,11);assert.equal(audit.unknownCountryRecords,0)
 assert.ok(audit.currentDetails.every(row=>row.location==='Bengaluru'&&row.country==='India'&&row.sourceNativeCountry===null&&row.postingDate===null&&row.closingDate===null))
 assert.ok(jobs.every(row=>row.countryEvidence==='matching-native-office-city-country'&&row.sourceNativeCountry===null&&row.sourceScopeComplete))
 assert.match(audit.currentDetails[0].description,/What We’re Looking For/);assert.match(audit.currentDetails[0].description,/Prior experience contributing to production-grade/)
 assert.equal(audit.currentDetails[0].applyUrl,urls[2]+'#assessment');assert.ok(!audit.currentDetails[0].description.includes('Upload Resume'))
 assert.deepEqual(io.calls,[...urls,urls[1]])
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory');assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,true)
})

test('a missing native office country does not infer India from Bengaluru',async()=>{
 const io=replay(body=>body.replaceAll('HQ, India','HQ'))
 const jobs=await run(io)
 assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.unknownCountryRecords,11)
 assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
})

test('an unrelated office country cannot qualify a role city',async()=>{
 const io=replay(body=>body.replaceAll('Bengaluru</span>','Other City</span>'))
 const jobs=await run(io)
 assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.unknownCountryRecords,11)
})

test('a hidden office country cannot qualify a role city',async()=>{
 const io=replay(body=>body.replaceAll('<span class="text-slate-500 text-xs">HQ, India','<span hidden class="text-slate-500 text-xs">HQ, India'))
 const jobs=await run(io)
 assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.unknownCountryRecords,11)
})

test('the same city with conflicting publisher countries remains held',async()=>{
 const io=replay(body=>body.replace('Hyderabad</span>','Bengaluru</span>').replace('<span class="text-slate-500 text-xs">India</span>','<span class="text-slate-500 text-xs">United States</span>'))
 const jobs=await run(io)
 assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.unknownCountryRecords,11)
})

test('closing country evidence cannot silently change with the same roles',async()=>{
 const io=replay((body,url,calls)=>url===urls[1]&&calls.length>2?body.replaceAll('HQ, India','HQ, United States'):body)
 await assert.rejects(run(io),/closing|country/i)
})

test('an additional active recruitment frame prevents full inventory proof',async()=>{
 const io=replay((body,url)=>url===urls[1]?body.replace('</body>','<iframe src="https://jobs.example.invalid/extra"></iframe></body>'):body)
 await assert.rejects(run(io),/frame/i)
})
test('hidden current jobs wrapper cannot qualify a listing',async()=>{
 const io=replay((body,url)=>url===urls[1]?body.replace('class="jobs-wrapper reveal"','hidden class="jobs-wrapper reveal"'):body)
 await assert.rejects(run(io),/active|wrapper|listing/i)
})
test('hidden required criteria do not qualify the full description',async()=>{
 const io=replay((body,url)=>url===urls[2]?body.replace('<h2 class="wp-block-heading">What We’re Looking For','<h2 hidden class="wp-block-heading">What We’re Looking For'):body)
 const jobs=await run(io);assert.equal(jobs.nativeCollectionEvidence.fullCriteriaRecords,10)
 assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(r=>r.sourceUrl===urls[2]&&/criteria/i.test(r.reason)))
})
test('changed native detail title is held independently',async()=>{
 const io=replay((body,url)=>{
  if(url!==urls[2])return body
  const changed=body.replace(/(<h1\b[^>]*>)\s*Full Stack Developer\s*(<\/h1>)/,'$1Different Developer$2')
  assert.notEqual(changed,body,'Title mutation must change the retained response');return changed
 })
 const jobs=await run(io);assert.equal(jobs.nativeCollectionEvidence.fullCriteriaRecords,10)
 assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(r=>r.sourceUrl===urls[2]&&/title/i.test(r.reason)))
})
test('responsibility bullets cannot replace a hidden required-criteria list',async()=>{
 const io=replay((body,url)=>{
  if(url!==urls[2])return body
  const changed=body.replace(/(What We’re Looking For<\/h2>\s*)<ul /,'$1<ul hidden ')
  assert.notEqual(changed,body,'Criteria mutation must change the retained response');return changed
 })
 const jobs=await run(io);assert.equal(jobs.nativeCollectionEvidence.fullCriteriaRecords,10)
 assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(r=>r.sourceUrl===urls[2]&&/criteria/i.test(r.reason)))
})
test('closing advertised count must agree with native card membership',async()=>{
 const io=replay((body,url,calls)=>url===urls[1]&&calls.length>2?body.replace('Open Jobs (11)','Open Jobs (12)'):body)
 await assert.rejects(run(io),/count|closing/i)
})
for(const status of [403,429])test('a denied native detail stops all later requests: '+status,async()=>{
 const calls=[],error=Object.assign(Error('HTTP '+status),{status,abortRetries:true})
 await assert.rejects(run({fetchText:async url=>{calls.push(url);if(url===urls[2])throw error;return bodies.get(url)}}),e=>e===error)
 assert.deepEqual(calls,urls.slice(0,3))
})
