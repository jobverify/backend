import test from 'node:test'
import assert from 'node:assert/strict'
import {run,ROOT_URL,HOME_URL,CAREERS_ROUTE_URL,LOCALIZED_CAREERS_URL} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {getScraperCatalog} from '../../scraper-support/providers/index.js'
globalThis.fetch=async()=>{throw Error('Synthetic Akbar discovery tests forbid network')}
const home='<title>Akbar Travels - Best Travel Website. Book Flights, Hotels, Holidays & more</title><p>Flights Hotel Visa Holidays Bus Cruise Forex Careers Akbar Travels</p>'
const careers='<link rel="canonical" href="https://www.akbartravels.com/in/careers"><h1>Careers</h1><p>Many Exciting job Opportunities Careers@akbartravels</p><a href="mailto:hr@akbartravels.com">Email</a><p>Please include the job designation in the subject line</p>'
const urls=[ROOT_URL,HOME_URL,CAREERS_ROUTE_URL,LOCALIZED_CAREERS_URL],bodies=['root redirect',home,'careers redirect',careers]
const response=(url,status,body,headers={})=>Object.defineProperty(new Response(body,{status,headers:{'content-type':'text/html',...headers}}),'url',{value:url})
test('configured four-response resume intake is discovery only, never company empty',async()=>{
 const calls=[];const jobs=await run({requestIntervalMs:0,now:()=> '2026-12-20T00:00:00.000Z',fetchImpl:async(url,init)=>{const i=calls.length;calls.push(url);assert.equal(url,urls[i]);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');return response(url,i%2===0?301:200,bodies[i],i%2===0?{location:urls[i+1]}:{})}})
 assert.deepEqual(calls,urls);assert.equal(jobs.length,0);const inventory=readInventoryEvidence(jobs),observation=readSourceObservationEvidence(jobs,'akbartravels'),audit=jobs.nativeCollectionEvidence
 assert.equal(inventory.status,'discovery-only');assert.equal(inventory.listingComplete,false);assert.equal(inventory.lifecycleCleanupAllowed,false);assert.equal(inventory.reportedTotal,null);assert.equal(observation.observedRecordCount,1);assert.equal(observation.observedVacancyCount,0);assert.equal(observation.sourceScopeComplete,false);assert.equal(observation.companyGlobalTotal,null);assert.equal(observation.companyIndiaTotal,null)
 assert.equal(audit.complete,false);assert.equal(audit.rawPages.length,4);audit.rawPages.forEach((p,i)=>assert.equal(p.bodyBase64,Buffer.from(bodies[i]).toString('base64')));assert.equal(audit.observations[0].originalHTML,careers)
 const assessment=assessSoftFailureAcquisition(getScraperCatalog().find(p=>p.source==='akbartravels'),jobs);assert.equal(assessment.cleanupOptions.replaceExisting,false);assert.equal(assessment.runnerOutcome.partial,true)
})
for (const location of [HOME_URL, '/in']) {
 test('a root 302 to '+location+' keeps the reviewed India intake scope',async()=>{
  const calls=[]
  const jobs=await run({requestIntervalMs:0,fetchImpl:async(url,init)=>{
   const index=calls.push(url)-1
   assert.equal(url,urls[index]);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
   if(index===0)return Object.defineProperty(new Response(null,{status:302,headers:{location}}),'url',{value:url})
   return response(url,index===2?301:200,bodies[index],index===2?{location:LOCALIZED_CAREERS_URL}:{})
  }})
  assert.deepEqual(calls,urls)
  assert.deepEqual(jobs.nativeCollectionEvidence.rawPages.map(page=>page.status),[302,200,301,200])
  const inventory=readInventoryEvidence(jobs)
  assert.equal(inventory.status,'discovery-only');assert.equal(inventory.reportedTotal,null);assert.equal(inventory.lifecycleCleanupAllowed,false)
 })
}
test('a root 302 to another regional publisher remains terminal',async()=>{
 const calls=[]
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async url=>{
  calls.push(url);return response(url,302,null,{location:'/ae'})
 }}),error=>error.status===302&&error.nativeResponseReceipt.bodyNotRead===true)
 assert.deepEqual(calls,[ROOT_URL])
})
test('a careers 302 cannot use the temporary root compatibility rule',async()=>{
 const calls=[]
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async url=>{
  const index=calls.push(url)-1
  if(index===0)return response(url,301,bodies[index],{location:HOME_URL})
  if(index===1)return response(url,200,bodies[index])
  return response(url,302,null,{location:LOCALIZED_CAREERS_URL})
 }}),error=>error.status===302&&error.nativeResponseReceipt.bodyNotRead===true)
 assert.deepEqual(calls,urls.slice(0,3))
})
test('unexpected root redirect is terminal before body and never followed',async()=>{let calls=0,cancels=0;await assert.rejects(run({requestIntervalMs:0,fetchImpl:async url=>{calls++;return Object.defineProperty(response(url,301,null,{location:'https://foreign.invalid/jobs'}),'body',{value:{cancel(){cancels++;return Promise.resolve()}}})}}),e=>e.status===301&&e.nativeResponseReceipt.bodyNotRead===true);assert.equal(calls,1);assert.equal(cancels,1)})
test('denied careers stops before any neighbor and preserves physical status',async()=>{let calls=0;await assert.rejects(run({requestIntervalMs:0,fetchImpl:async url=>{const i=calls++;return response(url,i===0?301:i===1?200:403,bodies[i],i===0?{location:HOME_URL}:{})}}),e=>e.status===403);assert.equal(calls,3)})
test('mixed legacy text and full Response hooks are held',async()=>{await assert.rejects(run({fetchPage:async()=>({}),fetchImpl:async()=>({})}),/mixed/)} )
