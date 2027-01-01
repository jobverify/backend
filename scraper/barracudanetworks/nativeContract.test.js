import fs from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {analyzePublishableJobs} from '../../scraper-support/utils/publishableJobMetrics.js'
const board='https://jobs.jobvite.com/barracuda-networks-inc/jobs',corporate='https://www.barracuda.com/company/careers',fixture=()=>JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/native-20261023.json.gz',import.meta.url))))
function mock(mutate=r=>r){const requests=[],index=new Map(),calls=new Map();for(const r of fixture().requests)index.set(r.url,[...(index.get(r.url)||[]),r]);return{requests,transport:async url=>{requests.push(url);const rows=index.get(url);assert.ok(rows,url);const i=calls.get(url)||0;calls.set(url,i+1);const r=rows[Math.min(i,rows.length-1)];return mutate({...r,body:Buffer.from(r.rawBodyBase64,'base64')},requests)}}}
const text=(r,fn)=>({...r,body:Buffer.from(fn(r.body.toString('utf8')))}),json=(r,fn)=>text(r,t=>JSON.stringify(fn(JSON.parse(t))))
test('Barracuda preserves the archived India details and holds any uncaptured worksite details', async () => {
  const m = mock(), jobs = await run({ transport: m.transport })
  assert.equal(jobs.length, 18)
  const audit = jobs[0].nativeCollectionEvidence
  const captured = new Set(fixture().requests.map(response => response.url))
  assert.equal(audit.observedListingCount, 50)
  assert.equal(audit.nativeReportedTotal, null)
  assert.equal(audit.candidateDetails, jobs.length + audit.exclusions.length + audit.failures.length)
  assert.ok(audit.unknownRawFailures.every(failure => failure.stage === 'native-detail' && !captured.has(failure.candidate.url)))
  assert.equal(audit.listingPaginationComplete, true)
  assert.equal(audit.closingInventoryMatches, true)
  assert.equal(m.requests.length, 5 + audit.candidateDetails)
  assert.ok(m.requests.every(url => !/\/apply|Careers\.aspx|Job\.aspx|\/login/.test(url)))
  const evidence = readInventoryEvidence(jobs)
  for (const job of jobs) {
    assert.equal(job.source, 'barracudanetworks')
    assert.equal(job.company, 'Barracuda Networks')
    assert.equal(job.country, 'India')
    assert.equal(job.city, 'Bangalore')
    assert.equal(job.sourceDescription, job.nativeVisibleDescriptionHTML)
    assert.ok(job.sourceDescription.length > 180)
    assert.equal(job.applyUrl, job.sourceUrl + '/apply')
    assert.equal(job.jobId, job.nativeFacts.nativeJobPosting.identifier)
    assert.equal(job.postingDate, job.nativeFacts.nativeJobPosting.datePosted)
    assert.equal(job.sourceListingComplete, evidence.listingComplete)
    assert.equal(job.lifecycleCleanupAllowed, false)
  }
  assert.equal(evidence.reportedTotal, null)
  assert.equal(evidence.listingComplete, audit.failures.length === 0)
})
test('native posting date takes precedence over corporate lastUpdatedDate and public ID is not a requisition',async()=>{const m=mock(),jobs=await run({transport:m.transport}),old=jobs.find(j=>j.jobId==='oFv2zfwv');assert.equal(old.postingDate,'2026-04-24');assert.equal(old.requisitionId,'27-0139');assert.notEqual(Date.parse(old.postingDate),Number(old.nativeCorporateLastUpdatedDate));assert.equal(analyzePublishableJobs([old],{now:new Date('2026-10-23T00:00:00Z')}).filterCounts.old,1);assert.ok(jobs.some(j=>j.requisitionId===null))})
test('a newly updated corporate record does not refresh native public-post age',async()=>{const m=mock(r=>r.url.endsWith('.careers.json')?json(r,p=>({...p,jobs:p.jobs.map(j=>({...j,lastUpdatedDate:'1792713600000'}))})):r),jobs=await run({transport:m.transport}),old=jobs.find(j=>j.jobId==='oFv2zfwv');assert.equal(old.postingDate,'2026-04-24');assert.equal(analyzePublishableJobs([old],{now:new Date('2026-10-23T00:00:00Z')}).eligibleJobs.length,0)})
test('missing description,country,publication or native application identity remains an explicit one-role failure',async()=>{const url='https://jobs.jobvite.com/barracuda-networks-inc/job/oFv2zfwv';for(const kind of['description','country','date','application','HTTP']){const m=mock(r=>r.url!==url?r:kind==='HTTP'?{...r,status:503}:text(r,h=>{if(kind==='description')return h.replaceAll('jv-job-detail-description','jv-missing-description');if(kind==='country')return h.replaceAll('"addressCountry": "India"','"addressCountry": "United States"');if(kind==='date')return h.replaceAll('"datePosted": "2026-04-24"','"datePosted": "2099-04-24"');return h.replaceAll('/job/oFv2zfwv/apply','/job/FOREIGN/apply')})),jobs=await run({transport:m.transport});assert.equal(jobs.length,17,kind);assert.ok(!jobs.some(j=>j.jobId==='oFv2zfwv'));assert.equal(jobs[0].nativeCollectionEvidence.failures.length,1,kind)}})
test('upstream first-page and corporate-feed failures never establish zero inventory',async()=>{for(const target of[board,'feed']){const m=mock(r=>(target==='feed'?r.url.endsWith('.careers.json'):r.url===target)?{...r,status:503}:r);await assert.rejects(run({transport:m.transport}),e=>{assert.equal(e.nativeEvidence.verifiedZeroInventory,false);assert.equal(e.nativeEvidence.cleanupAllowed,false);return true})}})
test('unmatched corporate/native role sets and unexpected pagination stay coverage gaps',async()=>{const m=mock(r=>r.url.endsWith('.careers.json')?json(r,p=>({...p,jobs:p.jobs.slice(1)})):r);await assert.rejects(run({transport:m.transport}),/incomplete|forbidden/i);const paging=mock(r=>r.url===board?text(r,h=>h.replace('</body>','<a rel="next" href="?page=2">Next</a></body>')):r);await assert.rejects(run({transport:paging.transport}),/incomplete|forbidden/i)})
test('closing board drift preserves earlier validated jobs with explicit incomplete evidence',async()=>{const m=mock((r,calls)=>r.url===board&&calls.filter(u=>u===board).length===2?text(r,h=>h.replaceAll('Cloud Site Reliability Senior Engineer','Changed native title')):r),jobs=await run({transport:m.transport});assert.equal(jobs.length,18);assert.equal(jobs[0].nativeCollectionEvidence.closingInventoryMatches,false)})
test('missing advertised corporate feed is a company-binding failure',async()=>{const m=mock(r=>r.url===corporate?text(r,h=>h.replaceAll('data-panel-endpoint','data-unavailable-panel')):r);await assert.rejects(run({transport:m.transport}),/incomplete|forbidden/i)})
