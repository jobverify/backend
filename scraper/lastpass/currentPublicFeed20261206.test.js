import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {verifyCurrentRegisteredCompletion} from '../riotgames.workday/currentCompletionTestSupport.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-public-feed-20261206.json.gz',import.meta.url))))
const [page,main,chunk,jobsFeed,officesFeed]=fixture.responses
const replay=async(transform=body=>body,negotiateScripts=false)=>{
 const calls=[],counts=new Map()
 const jobs=await run({now:()=>new Date(fixture.observedAt),requestIntervalMs:0,maxRequests:16,maxPages:8,fetchImpl:async(url,init)=>{
  calls.push(url);const count=(counts.get(url)||0)+1;counts.set(url,count)
  const row=fixture.responses.find(r=>r.requestedURL===url)||fixture.beforeResponses.find(r=>r.requestedURL===url)
  assert.ok(row,'Only captured current public declarations are admitted: '+url)
  if(negotiateScripts&&url===chunk.requestedURL&&!new Headers(init.headers).get('Accept').split(',').map(v=>v.trim()).includes('application/x-javascript')){
   const response=new Response(null,{status:406});Object.defineProperty(response,'url',{value:row.finalURL});return response
  }
  const response=new Response(transform(row.body,url,count),{status:row.status,headers:{'content-type':row.contentType}})
  Object.defineProperty(response,'url',{value:row.finalURL});return response
 }})
 return {jobs,calls}
}
const changeJson=(target,mutate)=>(body,url,count)=>{if(url!==target.requestedURL)return body;const value=JSON.parse(body);mutate(value,count);return JSON.stringify(value)}

test('registered LastPass follows the production resource-base override and reconciles all ten native records',async()=>{
 const {jobs,calls}=await replay(),evidence=readInventoryEvidence(jobs)
 assert.deepEqual(calls,[...fixture.responses,...fixture.responses].map(r=>r.requestedURL))
 assert.equal(jobs.length,0);assert.equal(evidence.reportedTotal,10);assert.equal(evidence.indiaFacetCount,0)
 assert.equal(evidence.status,'complete-inventory');assert.equal(evidence.listingComplete,true);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(jobs.nativeCollectionEvidence.nativePublicRecordCount,10)
 assert.equal(jobs.nativeCollectionEvidence.vacancyCount,9)
 assert.equal(jobs.nativeCollectionEvidence.nonVacancyRecords.length,1)
 const denver=jobs.nativeCollectionEvidence.nonIndiaRecords.find(r=>r.location==='Hybrid - Denver, CO')
 assert.deepEqual(denver.nativeCountries,['US']);assert.equal(denver.countryEvidence,'current-native-country-office-and-role-id-reconciliation')
})

test('LastPass public completeness survives registered metadata and runner diagnostics',async()=>{
 const {jobs}=await replay();verifyCurrentRegisteredCompletion(jobs,'lastpass',fixture.observedAt,10)
})

test('script content negotiation admits the publisher observed application/x-javascript representation',async()=>{
 assert.equal(chunk.contentType,'application/x-javascript')
 const {jobs}=await replay(body=>body,true);assert.equal(jobs.nativeCollectionEvidence.nativePublicRecordCount,10)
})

test('inactive current careers markup does not authorize a historical feed',async()=>{
 await assert.rejects(replay((body,url)=>url===page.requestedURL?body.replace('data-module="career-listing"','data-module="career-listing" hidden'):body),/active current careers widget/)
})

test('a changed production base assignment cannot reuse the reviewed loader profile',async()=>{
 await assert.rejects(replay((body,url)=>url===main.requestedURL?body.replace("? './' : '/assets/'","? './' : '/other/'"):body),/current main renderer contract/)
})

test('a changed production feed assignment cannot be mistaken for a development endpoint',async()=>{
 await assert.rejects(replay((body,url)=>url===chunk.requestedURL?body.replace("'/lpapi/marketing/getjobs'","'/lpapi/marketing/other'"):body),/current careers renderer contract/)
})

test('a native public total mismatch prevents completion',async()=>{
 await assert.rejects(replay(changeJson(jobsFeed,value=>{value.meta.total++})),/native public total/)
})

test('a native employer conflict cannot become a foreign exclusion',async()=>{
 await assert.rejects(replay(changeJson(jobsFeed,value=>{value.jobs[0].company_name='Other Company'})),/native employer/)
})

test('the country office must contain the same native role identity',async()=>{
 await assert.rejects(replay(changeJson(officesFeed,value=>{for(const office of value.offices)for(const department of office.departments)department.jobs=department.jobs.filter(j=>j.id!==4742379005)})),/office\/role identity reconciliation/)
})

test('an uncorroborated city-only location cannot be classified as foreign',async()=>{
 await assert.rejects(replay((body,url)=>{
  if(![jobsFeed.requestedURL,officesFeed.requestedURL].includes(url))return body
  const value=JSON.parse(body)
  if(url===jobsFeed.requestedURL){value.jobs[0].offices=[]}
  else{for(const office of value.offices)for(const department of office.departments)department.jobs=department.jobs.filter(j=>j.id!==4742379005)}
  return JSON.stringify(value)
 }),/native country unresolved/)
})

test('a role with an India country office refuses the zero-India proof',async()=>{
 await assert.rejects(replay((body,url)=>{
  if(![jobsFeed.requestedURL,officesFeed.requestedURL].includes(url))return body
  const value=JSON.parse(body)
  if(url===jobsFeed.requestedURL){for(const row of value.jobs)for(const office of row.offices)if(office.name==='US')office.name='India'}
  else{for(const office of value.offices)if(office.name==='US')office.name='India'}
  return JSON.stringify(value)
 }),/India roles require current extraction/)
})

test('an additional native continuation cannot silently certify a complete feed',async()=>{
 await assert.rejects(replay(changeJson(jobsFeed,value=>{value.next='more'})),/native public feed contract/)
})

test('a stable count with changed closing role fields prevents completion',async()=>{
 await assert.rejects(replay(changeJson(jobsFeed,(value,count)=>{if(count===2)value.jobs[0].updated_at='2026-12-06T00:00:00Z'})),/native inventory changed during closing read/)
})
