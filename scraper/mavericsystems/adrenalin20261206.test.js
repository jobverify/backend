import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {encodePublicId,jobURL} from './adrenalin20261206.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/adrenalin-20261206.json.gz',import.meta.url))))
const portal='https://iris.myadrenalin.com/CANDMICROSITE/'
const inventory='https://peoplesync1.myadrenalin.com/CANDMICROSITE/CPVacancyDetails/GetVacancyInformationWithoutToken'
const positionConfig='https://peoplesync1.myadrenalin.com/CANDMICROSITE/CPCandidateportalconfiguration/GetCandidatePortalConfigWithoutToken'
// Bodies are genuine. Repeated snapshots and each mutation below are simulated.
const transport=(mutate=()=>{})=>{
 const calls=[],counts=new Map()
 const fetchImpl=async(url,init)=>{
  calls.push({url,...init});const count=(counts.get(url)??0)+1;counts.set(url,count)
  assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  assert.ok(!new Headers(init.headers).has('authorization'));assert.ok(!new Headers(init.headers).has('cookie'))
  let packet=fixture.packets.find(p=>p.url===url&&(p.requestBody??undefined)===(init.body??undefined))
  if(!packet&&url===inventory){
   const base=fixture.packets.find(p=>p.url===url&&JSON.parse(p.requestBody).JOBID==='')
   const data=JSON.parse(base.body),query=JSON.parse(init.body)
   const match=data.Data[0].VacancyInformation.find(r=>encodePublicId(r.JOB_REQUEST_CODE)===query.JOBID)
   assert.ok(match,'Synthetic selected query must identify an actual fixture job')
   data.Data[0].JOBID=match.JOB_REQUEST_CODE
   packet={...base,body:JSON.stringify(data),requestBody:init.body}
  }
  assert.ok(packet,'Unexpected public request: '+url+' '+(init.body??''))
  assert.equal(init.method,packet.method??'GET')
  const result={body:packet.body,status:packet.status,mime:packet.headers?.['content-type']??(url.endsWith('.js')?'application/javascript':url.includes('WithoutToken')?'application/json':'text/html')}
  mutate({url,count,init,result})
  return Object.defineProperty(new Response(result.body,{status:result.status,headers:{'content-type':result.mime}}),'url',{value:url})
 }
 return{calls,fetchImpl,requestIntervalMs:0}
}
test('current default uses the delegated Adrenalin tenant and returns all 56 India vacancies with complete criteria',async()=>{
 const io=transport(),jobs=await run(io),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,56)
 assert.equal(jobs[0].title,'Functional Assurance | Senior Test Engineer')
 assert.equal(jobs[0].sourcePublishedHeading,'IND-CHEN-IND-IND-85')
 assert.ok(jobs.every(j=>j.sourceDetailComplete&&j.country==='India'&&j.sourceNativeCountry===null&&j.sourceCountryInferredFromLocation))
 assert.ok(jobs.every(j=>j.sourceNativeRecord.FUNCTION_DESC&&j.sourceNativeRecord.FUNCTION_RESPONSIBILITY&&j.jobDescription.includes(j.sourceNativeRecord.EXPERIENCE)))
 assert.ok(jobs.every(j=>j.applyUrl.startsWith(portal+'#/?CompanyID=MAVERICCLD&GroupId=defaultOU&JobID=')))
 assert.ok(jobs.every(j=>j.postingDate.length===10&&j.sourcePostingDateIsExact===false))
 assert.equal(audit.observedListingCount,63);assert.equal(audit.excludedNonIndiaJobs.length,7)
 assert.equal(audit.closingInventoryAfterDetails,true);assert.equal(audit.finalNativeInventoryMatch,true)
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(io.calls.at(-1).url,inventory)
 assert.ok(io.calls.filter(c=>c.method==='POST').every(c=>[inventory,positionConfig].includes(c.url)))
})

const mutateJSON=(result,edit)=>{const data=JSON.parse(result.body);edit(data);result.body=JSON.stringify(data)}
const firstIndia=data=>data.Data[0].VacancyInformation.find(r=>r.CITY==='Chennai')
test('public encoder and query reproduce the independently captured native job selection',()=>{
 const selected=fixture.packets.find(p=>p.encoding==='public-client-aes')
 const body=JSON.parse(selected.requestBody),response=JSON.parse(selected.body)
 assert.equal(encodePublicId(response.Data[0].JOBID),body.JOBID)
 assert.equal(encodePublicId('MAVERICCLD'),'UUx0dXCMo9LkC0go6reqvQ==')
 assert.equal(encodePublicId('defaultOU'),'vrr0nzxsgCyo6GkEF0XU1g==')
 assert.equal(new URLSearchParams(jobURL(response.Data[0].JOBID).split('#/?')[1]).get('JobID'),body.JOBID)
 assert.throws(()=>jobURL('not-a-native-id'),/identity/)
})
for(const [name,edit,pattern] of [
 ['missing description',r=>{r.FUNCTION_DESC=''},/criteria/],
 ['placeholder responsibilities',r=>{r.FUNCTION_RESPONSIBILITY='TBD'},/criteria/],
 ['hidden-only description',r=>{r.FUNCTION_DESC='<p hidden>Private hidden criteria</p>'},/criteria/],
 ['conflicting workplace',r=>{r.LOCATION_NAME='Riyadh'},/workplace/],
 ['new native country field',r=>{r.COUNTRY='United States'},/unreviewed vacancy/],
 ['invalid calendar date',r=>{r.POSTED_ON='2026-02-30T10:00:00'},/calendar date/],
 ['missing position',r=>{r.POSITION_ID='0000000000000000'},/position/],
])test(name+' withholds that role and prevents a complete source result',async()=>{
 const jobs=await run(transport(({url,result})=>{if(url===inventory)mutateJSON(result,d=>edit(firstIndia(d)))}))
 assert.equal(jobs.length,55);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
 assert.ok(jobs.nativeCollectionEvidence.failures.some(f=>pattern.test(f.reason)))
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('unknown native city remains held even when the job heading starts with IND',async()=>{
 const jobs=await run(transport(({url,result})=>{
  if(url===inventory)mutateJSON(result,d=>{const r=firstIndia(d);r.CITY=r.LOCATION_NAME='Unreviewed City';r.LOCATION_ID='0000000000000000'})
  if(url===positionConfig)mutateJSON(result,d=>d.Data[0].LocationList.push({LocationId:'0000000000000000',LocationTitle:'Unreviewed City',Status:'A'}))
 }))
 assert.equal(jobs.length,55);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.ok(jobs.nativeCollectionEvidence.coverageReasons.some(r=>r.includes('unknown')))
})
test('an opaque requisition prefix never overrides the job-owned workplace',async()=>{
 const jobs=await run(transport(({url,result})=>{if(url===inventory)mutateJSON(result,d=>{firstIndia(d).FUNCTION_NAME='USA-CODE-ONLY'})}))
 assert.equal(jobs.length,56);assert.equal(jobs[0].sourcePublishedHeading,'USA-CODE-ONLY');assert.equal(jobs[0].country,'India')
})
test('native label translations are retained in the published heading',async()=>{
 const jobs=await run(transport(({url,result})=>{if(url.includes('GetMLMLable'))mutateJSON(result,d=>{d.Data[0]['IND-CHEN-IND-IND-85']='Publisher heading~E'})}))
 assert.equal(jobs[0].sourcePublishedHeading,'Publisher heading')
 assert.equal(jobs[0].title,'Functional Assurance | Senior Test Engineer')
})
test('closing membership changes retain the coverage hold',async()=>{
 const jobs=await run(transport(({url,count,result})=>{if(url===inventory&&count===3)mutateJSON(result,d=>d.Data[0].VacancyInformation.pop())}))
 assert.equal(jobs.nativeCollectionEvidence.finalNativeInventoryMatch,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('closing position changes retain the coverage hold even when vacancy IDs match',async()=>{
 const jobs=await run(transport(({url,count,result})=>{if(url===positionConfig&&count===2)mutateJSON(result,d=>{d.Data[0].PositionList.find(p=>p.PositionId==='4C25D2D1252A4AD4').PositionShortTitle+=' updated'})}))
 assert.equal(jobs.nativeCollectionEvidence.finalNativeInventoryMatch,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('ordering changes do not create a false inventory gap',async()=>{
 const jobs=await run(transport(({url,count,result})=>{if(url===inventory&&count===3)mutateJSON(result,d=>d.Data[0].VacancyInformation.reverse())}))
 assert.equal(jobs.nativeCollectionEvidence.finalNativeInventoryMatch,true);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
})
for(const maxJobs of [0,2])test('caller limit '+maxJobs+' keeps full observed inventory and prohibits cleanup',async()=>{
 const jobs=await run({...transport(),maxJobs})
 assert.equal(jobs.length,maxJobs);assert.equal(jobs.nativeCollectionEvidence.observedListingCount,63)
 assert.equal(jobs.nativeCollectionEvidence.collectionCompleteBeforeLimit,true);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('a genuinely empty native feed is distinct from an unknown or failed inventory',async()=>{
 const jobs=await run(transport(({url,result})=>{if(url===inventory)mutateJSON(result,d=>{d.Data[0].VacancyInformation=[]})}))
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs).status,'verified-empty')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
})
test('an entirely overseas feed is complete with zero India roles, not an empty global inventory',async()=>{
 const jobs=await run(transport(({url,result})=>{if(url===inventory)mutateJSON(result,d=>{d.Data[0].VacancyInformation=d.Data[0].VacancyInformation.filter(r=>['Riyadh','Irving'].includes(r.CITY))})}))
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs).status,'complete-inventory')
 assert.equal(readInventoryEvidence(jobs).reportedTotal,7);assert.equal(readInventoryEvidence(jobs).indiaFacetCount,0)
})
for(const [name,edit,pattern] of [
 ['duplicate IDs',d=>d.Data[0].VacancyInformation.push(d.Data[0].VacancyInformation[0]),/duplicate/],
 ['new pagination',d=>{d.Data[0].HasMore=true},/pagination schema/],
 ['invalid response',d=>{d.IsValid=false},/response envelope/],
])test(name+' cannot masquerade as a complete or empty inventory',async()=>{
 await assert.rejects(run(transport(({url,result})=>{if(url===inventory)mutateJSON(result,edit)})),pattern)
})
test('changed public client code is held before reading native vacancies',async()=>{
 const io=transport(({url,result})=>{if(url.includes('/main-'))result.body+=';/* unreviewed */'})
 await assert.rejects(run(io),/program changed/);assert.ok(io.calls.every(c=>c.url!==inventory))
})
test('a UTF-8 byte-order mark does not create false client-program drift',async()=>{
 const jobs=await run(transport(({url,result})=>{if(url.endsWith('.js'))result.body='\uFEFF'+result.body}))
 assert.equal(jobs.length,56);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
})
test('a retired or hidden employer handoff cannot qualify a new ATS tenant',async()=>{
 const io=transport(({url,result})=>{if(url.includes('maveric-systems.com'))result.body='<div hidden>'+result.body+'</div>'})
 await assert.rejects(run(io),/delegation changed/)
})
test('an access denial stops without retry or verified-zero output',async()=>{
 const io=transport(({url,result})=>{if(url===inventory){result.status=403;result.body='Forbidden'}})
 await assert.rejects(run(io),/403/)
 assert.equal(io.calls.filter(c=>c.url===inventory).length,1)
})
test('caller cancellation starts no requests',async()=>{
 const io=transport(),controller=new AbortController();controller.abort(Error('Canceled by caller'))
 await assert.rejects(run({...io,signal:controller.signal}),/Canceled by caller/);assert.equal(io.calls.length,0)
})
test('registered scraper retains the complete native inventory and joined role evidence',async()=>{
 const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
 const provider=getScraperCatalog().find(p=>p.source==='mavericsystems')
 const jobs=await createCatalogScraper(provider).run(transport())
 assert.equal(jobs.length,56);assert.equal(jobs[0].sourceNativeCountry,null)
 assert.equal(jobs.nativeCollectionEvidence.observedListingCount,63)
 assert.equal(readInventoryEvidence(jobs).listingComplete,true);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
})
test('registered scraper preserves the lifecycle hold for an empty caller-capped result',async()=>{
 const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
 const jobs=await createCatalogScraper(getScraperCatalog().find(p=>p.source==='mavericsystems')).run({...transport(),maxJobs:0})
 assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.observedListingCount,63)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
