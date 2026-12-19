import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {RECRUITMENT_OBSERVATIONS} from '../../scraper-support/utils/verifiedRecruitment.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-careers-20261206.json.gz',import.meta.url))))
const home='https://mistral.ai/',careers='https://mistral.ai/careers/'
const feed='https://api.ashbyhq.com/posting-api/job-board/mistral.ai'
const replay=async mutate=>{
  const calls=[],responses=new Map(fixture.responses.map(row=>[row.requestedURL,row]))
  const jobs=await run({now:()=>fixture.capturedAt,maxRequests:16,maxPages:8,maxDetails:6,sourceTimeoutMs:10000,
    fetchImpl:async(url,init)=>{
      calls.push(String(url));assert.equal(init.method||'GET','GET')
      const record=responses.get(String(url));assert.ok(record,'Only current declared public responses can be replayed: '+url)
      const body=mutate?mutate(String(url),record.body):record.body
      const response=new Response(body,{status:record.status,headers:{'content-type':record.contentType}})
      Object.defineProperty(response,'url',{value:record.finalURL})
      return response
    }})
  return {jobs,calls}
}

test('the registered Mistral source reaches its current careers handoff and extracts both native India roles',async()=>{
  const {jobs,calls}=await replay()
  assert.deepEqual(calls,[home,careers,feed])
  assert.deepEqual(jobs.map(row=>row.jobId).sort(),fixture.expectedIndiaIds.toSorted())
  assert.equal(jobs[RECRUITMENT_OBSERVATIONS].nativeRecords,288)
  for(const row of jobs){
    assert.equal(row.country,'India')
    assert.ok(row.sourceDescription.length>100)
    assert.equal(row.sourceScopeComplete,false)
    assert.equal(row.lifecycleCleanupAllowed,false)
  }
  assert.equal(readInventoryEvidence(jobs).listingComplete,false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('the corrected root cannot use the old board when the current careers page no longer declares it',async()=>{
  let changed=false
  await assert.rejects(replay((url,body)=>{
    if(url!==careers)return body
    assert.ok(body.includes('href="https://jobs.ashbyhq.com/mistral.ai"'));changed=true
    return body.replaceAll('href="https://jobs.ashbyhq.com/mistral.ai"','href="https://unrelated.example/"')
  }),/Current verified recruitment inventory is unavailable/)
  assert.equal(changed,true,'The current careers publisher must actually be inspected')
})

test('India titles and city names cannot replace explicit native country on primary or secondary locations',async()=>{
  const {jobs}=await replay((url,body)=>{
    if(url!==feed)return body
    const data=JSON.parse(body)
    for(const row of data.jobs)for(const location of [row,...(row.secondaryLocations||[])]){
      const address=location.address?.postalAddress
      if(address?.addressCountry==='India')address.addressCountry='United States'
    }
    return JSON.stringify(data)
  })
  assert.equal(jobs.length,0)
  assert.equal(jobs[RECRUITMENT_OBSERVATIONS].nativeRecords,288)
  assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).listingComplete,false)
  assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
