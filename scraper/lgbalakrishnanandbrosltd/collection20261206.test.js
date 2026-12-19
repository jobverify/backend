import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,isCompleteScraperAttempt,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/collection-20261206.json.gz',import.meta.url))))
const profile=JSON.parse(readFileSync(new URL('./collectionProfile20261206.json',import.meta.url),'utf8'))
const provider=getScraperCatalog().find(row=>row.source==='lgbalakrishnanandbrosltd')
const listing='https://connectgate.lgbportal.co.in/careers/'
const firstRole=listing+'job_apply/ed7434ee-bfdb-4a2b-9dc3-e312504ce048'
async function replay(edit=(packet,body)=>body,options={}){
 const calls=[],counts=new Map()
 const jobs=await createCatalogScraper(provider).run({...options,requestIntervalMs:0,fetchImpl:async(url,init)=>{
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const count=(counts.get(url)??0)+1;counts.set(url,count)
  const candidates=fixture.responses.filter(row=>row.requestedUrl===url),packet=candidates[count-1]??candidates[0]
  assert.ok(packet,'Only recorded declared public GET endpoints')
  const body=Buffer.from(packet.bodyBase64,'base64').toString('utf8')
  assert.equal(createHash('sha256').update(body).digest('hex'),packet.sha256)
  calls.push({url,count})
  return Object.defineProperty(new Response(edit(packet,body,count),{status:packet.status,headers:packet.headers}),'url',{value:packet.url})
 }})
 return{jobs,calls}
}

test('LGB recovers all ten complete native vacancies with explicit geographic inference and a final census',async()=>{
 const {jobs,calls}=await replay(),audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs)
 assert.deepEqual(jobs.map(job=>job.jobId),profile.details.map(row=>row.id))
 assert.equal(inventory.status,'complete-inventory');assert.equal(inventory.reportedTotal,10);assert.equal(inventory.indiaFacetCount,10)
 assert.equal(inventory.listingComplete,true);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(isCompleteScraperAttempt(assessSoftFailureAcquisition(provider,jobs).runnerOutcome),true)
 assert.equal(calls.length,43)
 assert.ok(calls.findIndex(row=>row.url===listing&&row.count===3)>calls.findLastIndex(row=>row.url.includes('/job_apply/')))
 assert.equal(audit.closingFullDetailModelsMatch,false)
 assert.equal(audit.observedListingCount,10);assert.equal(audit.nativeOpeningModel.records.length,10)
 assert.equal(audit.closingSemanticDetailsMatch,true);assert.equal(audit.finalNativeInventoryMatch,true)
 for(const job of jobs){
  assert.equal(job.country,'India');assert.equal(job.sourceNativeCountry,null)
  assert.equal(job.sourceCountryInferredFromLocation,true)
  assert.equal(job.sourceCountryEvidence.kind,'geographic-inference-from-job-workplace')
  assert.ok(job.sourceCountryEvidence.authorityURL.startsWith('https://'))
  assert.equal(job.sourceDetailComplete,true);assert.equal(job.postingDate,null)
  assert.equal(job.applicationSubmitted,false);assert.equal(job.applicationValidationQualified,false)
 }
})

test('LGB keeps every published qualification, age, language, experience and skill section',async()=>{
 const {jobs}=await replay(),first=jobs[0]
 for(const heading of ['Qualifications','Languages','Required Experience','Relevent Experience','Age','Description :','Responsibilities :','Technical Skills :','Soft Skills :'])assert.ok(first.jobDescription.includes(heading),heading)
 assert.ok(first.jobDescription.length>5000);assert.doesNotMatch(first.jobDescription,/About the company|Log In/)
 assert.equal(first.experienceRequired,'3 - 5 Years')
 assert.ok(first.minimumQualification.includes("Bachelor's Degree"))
 assert.ok(first.requiredSkills.some(skill=>skill.includes('Statistical Process Control')))
 assert.equal(jobs.nativeCollectionEvidence.nativeOpeningDetails[0].nativeCountry,null)
 assert.ok(jobs.nativeCollectionEvidence.nativeOpeningDetails[0].literalApplicationDeclarations.length>0)
})

for(const workplace of ['BOSTON-02108','COIMBATORE - 641006, United States'])test('LGB holds an unreviewed job workplace '+workplace+' despite the India company footer',async()=>{
 const original=profile.details[0].location
 const {jobs}=await replay((packet,body)=>packet.requestedUrl===listing||packet.requestedUrl===firstRole?body.replace(original,workplace):body)
 assert.equal(jobs.length,9);assert.ok(!jobs.some(job=>job.jobId==='A1726'))
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.ok(jobs.nativeCollectionEvidence.failures.some(row=>row.id==='A1726'&&row.reason==='unresolved-job-workplace-country'))
})

for(const addition of ['<img src="/mandatory-criteria.png">','<span hidden>Additional mandatory restriction</span>'])test('LGB holds nontext or hidden native criteria '+addition,async()=>{
 const {jobs}=await replay((packet,body)=>packet.requestedUrl===firstRole?body.replace('Requirments :','Requirments :'+addition):body)
 assert.equal(jobs.length,9);assert.ok(!jobs.some(job=>job.jobId==='A1726'))
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('LGB rejects real closing criteria changes while tolerating only rotating CSRF values',async()=>{
 const {jobs}=await replay((packet,body,count)=>packet.requestedUrl===firstRole&&count===2?body.replace('Oversee daily operations','Lead newly restricted daily operations'):body)
 assert.equal(jobs.length,9);assert.ok(!jobs.some(job=>job.jobId==='A1726'))
 assert.ok(jobs.nativeCollectionEvidence.failures.some(row=>row.id==='A1726'&&row.reason==='changed-own-native-publication'))
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})

test('LGB does not normalize changed application consent/schema along with CSRF values',async()=>{
 const {jobs}=await replay((packet,body,count)=>packet.requestedUrl===firstRole&&count===2?body.replace('id="consentCheckbox"','id="consentCheckbox" data-new-required-rule="true"'):body)
 assert.equal(jobs.length,9);assert.ok(!jobs.some(job=>job.jobId==='A1726'))
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})

test('LGB removes a role lost after closing detail reads and retains a coverage gap',async()=>{
 let changed=false
 const {jobs}=await replay((packet,body,count)=>{
  if(packet.requestedUrl!==listing||count!==3)return body
  const marker='<div class="row job-card justify-content-between bg-white my-3 px-3">'
  const first=body.indexOf(marker),next=body.indexOf(marker,first+marker.length)
  assert.ok(first>0&&next>first);assert.match(body.slice(first,next),/A1726/)
  changed=true;return body.slice(0,first)+body.slice(next)
 })
 assert.equal(changed,true);assert.equal(jobs.length,9)
 assert.ok(!jobs.some(job=>job.jobId==='A1726'));assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(jobs.nativeCollectionEvidence.nativeFinalModel.records.length,9)
})

test('LGB never calls a filtered search a complete unfiltered inventory',async()=>{
 await assert.rejects(replay((packet,body)=>packet.requestedUrl===listing?body.replace('id="tagsInput" value=""','id="tagsInput" value="engineer"'):body),/unfiltered native listing/)
})

test('LGB retains all observed roles but holds completeness when the source advertises another page',async()=>{
 const {jobs}=await replay((packet,body)=>packet.requestedUrl===listing?body.replace('<div class="row job-card','<div id="loadMoreDiv"><button id="loadMoreBtn" data-next-page="2">Load more</button></div><div class="row job-card'):body)
 assert.equal(jobs.length,10);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.ok(jobs.nativeCollectionEvidence.coverageReasons.includes('additional-native-pages-advertised'))
})

test('LGB applies a caller cap after full reconciliation and keeps cleanup disabled for the limited result',async()=>{
 const {jobs,calls}=await replay(undefined,{maxJobs:1})
 assert.equal(jobs.length,1);assert.equal(calls.length,43)
 assert.equal(jobs.nativeCollectionEvidence.observedVacancyCount,10)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('LGB does not silently omit a hidden native vacancy from a complete inventory',async()=>{
 await assert.rejects(replay((packet,body)=>packet.requestedUrl===listing?body.replace('<div class="row job-card','<div hidden class="row job-card'):body),/hidden native vacancy/)
})

test('LGB verifies a genuinely empty native listing only after all three unfiltered censuses',async()=>{
 const stripCards=body=>{
  const marker='<div class="row job-card justify-content-between bg-white my-3 px-3">'
  for(let removed=0;removed<40;removed++){
   const start=body.indexOf(marker);if(start===-1)return body
   const tags=/<\/?div\b[^>]*>/g;tags.lastIndex=start
   let depth=0,end=null,match
   while((match=tags.exec(body))){depth+=match[0].startsWith('</')?-1:1;if(depth===0){end=tags.lastIndex;break}}
   assert.ok(end);body=body.slice(0,start)+body.slice(end)
  }
  throw Error('Fixture card bound exceeded')
 }
 const {jobs,calls}=await replay((packet,body)=>packet.requestedUrl===listing?stripCards(body):body)
 const inventory=readInventoryEvidence(jobs)
 assert.equal(jobs.length,0);assert.equal(inventory.status,'verified-empty')
 assert.equal(inventory.reportedTotal,0);assert.equal(inventory.indiaFacetCount,0)
 assert.equal(calls.filter(row=>row.url===listing).length,3)
 assert.equal(jobs.nativeCollectionEvidence.observedListingCount,0)
 assert.equal(isCompleteScraperAttempt(assessSoftFailureAcquisition(provider,jobs).runnerOutcome),true)
})
