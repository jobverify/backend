import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {extractSearchConfiguration,JOBS_SEARCH_URL,run,extractJsonpPayload} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden,isCompleteScraperAttempt} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-collection-20261206.json.gz',import.meta.url))))
const text=p=>Buffer.from(p.bodyBase64,'base64').toString('utf8')
const html=text(fixture.packets.find(p=>p.url===JOBS_SEARCH_URL))
const expected={apiBaseUrl:'https://jobsapi-internal.m-cloud.io/api/',organizationId:'2030',filters:['ats_portalid:Workday-MuleAPI-External','is_internal:allstate_careers'],limit:10}
const transport=(change=(body)=>body)=>{
 const requests=[],counts=new Map()
 const read=async url=>{
  requests.push(url);const count=(counts.get(url)??0)+1;counts.set(url,count)
  const p=fixture.packets.find(p=>p.url===url);assert.ok(p,'Only original public capture URLs: '+url)
  return change(text(p),{url,count})
 }
 return{requests,fetchText:read,fetchJsonpText:read}
}
test('current 319 search deployment preserves the exact employer and external India-feed bindings',()=>{
 assert.deepEqual(extractSearchConfiguration(html),expected)
})
test('per-request numeric telemetry timings do not alter recruiting authority',()=>{
 for(const value of [0,1,999,100.25])assert.deepEqual(extractSearchConfiguration(html.replace('"applicationTime":6','"applicationTime":'+value).replace('"queueTime":0','"queueTime":12')),expected)
})
test('computed timing values, other telemetry changes, extra programs and unreviewed client versions remain rejected',()=>{
 for(const change of [
  s=>s.replace('"applicationTime":6','"applicationTime":(CWS.jobs.set_options({org_id:"9999"}),6)'),
  s=>s.replace('"applicationTime":6','"applicationTime":"6"'),
  s=>s.replace('"applicationTime":6','"applicationTime":-1'),
  s=>s.replace('"applicationID":"121917868"','"applicationID":"999"'),
  s=>s.replaceAll('ver=4.5.4-319','ver=4.5.4-320'),
  s=>s.replace('</body>','<script>CWS.jobs["set_options"]({org_id:"9999"})</script></body>'),
 ]){const changed=change(html);assert.notEqual(changed,html);assert.throws(()=>extractSearchConfiguration(changed),/Allstate/)}
})
test('current full India feed closes every row and detail with current reviewed clients',async()=>{
 const io=transport(),jobs=await run(io),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,4);assert.ok(jobs.every(j=>j.country==='India'&&j.sourceDetailComplete&&j.sourceScopeComplete&&j.lifecycleCleanupAllowed))
 assert.equal(io.requests.length,14);assert.equal(audit.sourceScopeComplete,true)
 assert.equal(audit.reviewedCurrentPrograms,true);assert.equal(audit.closingRawRowsMatch,true)
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(readInventoryEvidence(jobs).reportedTotal,4)
 const assessed=assessSoftFailureAcquisition({source:'allstate',companyName:'Allstate'},jobs)
 assert.equal(isCompleteScraperAttempt(assessed.runnerOutcome),true)
 const finalApi=io.requests.findLastIndex(u=>u.startsWith(expected.apiBaseUrl))
 assert.ok(io.requests.every((u,i)=>!/^https:\/\/www\.allstate.jobs\/job\//.test(u)||i<finalApi))
})
test('closing telemetry timing differences keep an otherwise identical collection complete',async()=>{
 const jobs=await run(transport((body,{url,count})=>url===JOBS_SEARCH_URL&&count===2?body.replace('"applicationTime":6','"applicationTime":17'):body))
 assert.equal(jobs.length,4);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
})
test('the declared current search client must match the reviewed complete body on both passes',async()=>{
 for(const phase of [1,2]){
  const io=transport((body,{url,count})=>url.includes('/cws.jobs.js?')&&count===phase?body+'\nCWS.jobs.set_options({org_id:"9999"});':body)
  await assert.rejects(run(io),/current search client/)
  assert.equal(io.requests.filter(u=>u.includes('/cws.jobs.js?')).length,phase)
 }
})
test('current caller caps and raw-row drift cannot inherit completion from the approved deployment',async()=>{
 const capped=await run({...transport(),maxJobs:2})
 assert.equal(capped.length,2);assert.equal(sourceLifecycleCleanupForbidden(capped),true)
 assert.equal(readInventoryEvidence(capped).status,'coverage-gap')
 const io=transport((body,{url,count})=>{
  if(!url.startsWith(expected.apiBaseUrl)||count!==2)return body
  const payload=extractJsonpPayload(body);payload.queryResult[0].update_date='changed'
  return 'jobverifyAllstateCallback('+JSON.stringify(payload)+')'
 })
 await assert.rejects(run(io),/closing full raw inventory rows changed/)
})
test('only two explicit coherent zero counts can establish a complete current empty India feed',async()=>{
 const io=transport((body,{url})=>url.startsWith(expected.apiBaseUrl)?'jobverifyAllstateCallback({"totalHits":0,"queryResult":[]})':body)
 const jobs=await run(io)
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs).status,'verified-empty')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(io.requests.filter(u=>u.startsWith(expected.apiBaseUrl)).length,2)
})
test('an expired closing date or future publication cannot authorize current completion even when status says Open',async()=>{
 for(const [field,value]of [['close_date','2020-01-01'],['open_date','2099-01-01'],['close_date','not-a-date']]){
  const io=transport((body,{url})=>{
   if(!url.startsWith(expected.apiBaseUrl))return body
   const payload=extractJsonpPayload(body);payload.queryResult[0][field]=value
   return 'jobverifyAllstateCallback('+JSON.stringify(payload)+')'
  })
  await assert.rejects(run(io),/expired|future|native date/i)
 }
})
