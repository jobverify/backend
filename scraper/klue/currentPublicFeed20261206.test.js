import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {verifyCurrentRegisteredCompletion} from '../riotgames.workday/currentCompletionTestSupport.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-public-feed-20261206.json.gz',import.meta.url))))
const [page,script,feed]=fixture.responses
const replay=async(transform=(body)=>body)=>{
 const calls=[],counts=new Map()
 const jobs=await run({now:()=>new Date(fixture.observedAt),requestIntervalMs:0,maxPages:8,maxRequests:16,fetchImpl:async url=>{
  calls.push(url);const count=(counts.get(url)||0)+1;counts.set(url,count)
  const row=fixture.responses.find(r=>r.requestedURL===url)||fixture.beforeResponses.find(r=>r.requestedURL===url)
  assert.ok(row,'Only captured current declarations are admitted: '+url)
  const response=new Response(transform(row.body,url,count),{status:row.status,headers:{'content-type':row.contentType}})
  Object.defineProperty(response,'url',{value:row.finalURL});return response
 }})
 return {jobs,calls}
}
const changeFeed=mutate=>(body,url,count)=>{
 if(url!==feed.requestedURL)return body
 const value=JSON.parse(body);mutate(value,count);return JSON.stringify(value)
}

test('registered Klue reads its current declared Ashby feed and rechecks all seven public foreign roles',async()=>{
 const {jobs,calls}=await replay(),evidence=readInventoryEvidence(jobs)
 assert.deepEqual(calls,[page.requestedURL,script.requestedURL,feed.requestedURL,page.requestedURL,script.requestedURL,feed.requestedURL])
 assert.equal(jobs.length,0)
 assert.equal(evidence.status,'complete-inventory');assert.equal(evidence.reportedTotal,7);assert.equal(evidence.indiaFacetCount,0)
 assert.equal(evidence.listingComplete,true);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(jobs.nativeCollectionEvidence.nativePublicRecordCount,7)
 assert.ok(jobs.nativeCollectionEvidence.nonIndiaRecords.every(r=>r.nativeLocations.every(l=>['Canada','United Kingdom'].includes(l.nativeCountry))))
})

test('Klue completeness survives the registered provider and runner diagnostics',async()=>{
 const {jobs}=await replay();verifyCurrentRegisteredCompletion(jobs,'klue',fixture.observedAt,7)
})

test('an inactive widget cannot authorize the current native feed',async()=>{
 await assert.rejects(replay((body,url)=>url===page.requestedURL?body.replace('class="job-listing"','class="job-listing" hidden'):body),/active current careers widget/)
})

test('the declared data-api selector must select the Ashby branch',async()=>{
 await assert.rejects(replay((body,url)=>url===page.requestedURL?body.replace('data-api="ashby"','data-api="lever"'):body),/active current careers widget/)
})

test('a changed executable feed callback cannot inherit the reviewed binding',async()=>{
 await assert.rejects(replay((body,url)=>url===script.requestedURL?body.replace('createJobsAshby(data);','createJobs(data);'):body),/reviewed current renderer contract/)
})

test('missing explicit country cannot become a verified foreign record',async()=>{
 await assert.rejects(replay(changeFeed(value=>{delete value.jobs[0].address.postalAddress.addressCountry})),/native country unresolved/)
})

test('a new India primary location refuses a zero-India proof',async()=>{
 await assert.rejects(replay(changeFeed(value=>{value.jobs[0].address.postalAddress.addressCountry='India'})),/India roles require current extraction/)
})

test('India secondary locations cannot be hidden by a foreign primary country',async()=>{
 await assert.rejects(replay(changeFeed(value=>{value.jobs[1].secondaryLocations[0].address.postalAddress.addressCountry='India'})),/India roles require current extraction/)
})

test('additional declared native feed pagination prevents a completeness claim',async()=>{
 await assert.rejects(replay(changeFeed(value=>{value.nextCursor='more'})),/unpaginated native public feed/)
})

test('native role URLs must stay in the currently declared employer account',async()=>{
 await assert.rejects(replay(changeFeed(value=>{value.jobs[0].jobUrl=value.jobs[0].jobUrl.replace('/klue/','/other/')})),/native role identity/)
})

test('a title change in the closing feed prevents source cleanup qualification',async()=>{
 await assert.rejects(replay(changeFeed((value,count)=>{if(count===2)value.jobs[0].title+=' changed'})),/native inventory changed during closing read/)
})
