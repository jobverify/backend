import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as lloyds from './script.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const original=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/native-current-20261129.json.gz',import.meta.url))))
const api=lloyds.JOBS_API_URL.replace(/\/jobs$/,''),legalURL='https://lloydstechnologycentre.com/corporate-details'
const firstID='167401',firstURL=api+original.pages[0].payload.jobPostings[0].externalPath
const clone=()=>structuredClone(original)
async function runFixture(fixture=clone(),hooks={}){
 const calls=[]
 const jobs=await lloyds.createLloydsTechnologyCentreScraper({now:()=> '2026-11-29T06:00:00.000Z'}).run({
  fetchText:async url=>{calls.push({url,method:'GET'});const value=fixture.texts[fixture.textAliases[url]??url];assert.equal(typeof value,'string','Only genuine captured native text '+url);return value},
  fetchJson:async(url,options={})=>{
   const method=options.method??'GET';calls.push({url,method,body:options.body??null});hooks.beforeJSON?.(url,options)
   if(url===api+'/approot'){assert.equal(method,'GET');return structuredClone(fixture.approot)}
   if(url===lloyds.JOBS_API_URL){assert.equal(method,'POST');const page=fixture.pages.find(row=>row.requestBody===options.body);assert.ok(page,'Exact captured empty-filter listing body');return structuredClone(page.payload)}
   assert.equal(method,'GET');assert.ok(Object.hasOwn(fixture.details,url),'Only declared genuine role JSON '+url);return structuredClone(fixture.details[url])
  },
 })
 return {jobs,calls}
}

test('all43 genuine current native roles retain exact full criteria, country, legal employer and role identity',async()=>{
 const {jobs,calls}=await runFixture()
 assert.equal(jobs.length,43)
 assert.deepEqual(jobs.map(x=>x.jobId),original.pages.flatMap(page=>page.payload.jobPostings.map(x=>x.bulletFields[0])))
 for(const job of jobs){
  const payload=original.details[api+new URL(job.sourceUrl).pathname.split('/Lloyds_Technology_Centre')[1]]
  assert.ok(payload)
  assert.equal(job.jobDescription,payload.jobPostingInfo.jobDescription)
  assert.equal(job.sourceDescription,payload.jobPostingInfo.jobDescription)
  assert.equal(job.closingDate,payload.jobPostingInfo.endDate??null,'Preserve the actual native closing calendar without inventing a timestamp')
  assert.equal(job.sourceClosingDateIsExact,false)
  assert.equal(job.country,'India');assert.equal(job.legalEmployer,'Lloyds Offshore Global Services Private Limited')
  assert.equal(job.sourceDetailComplete,true);assert.equal(job.link,job.sourceUrl)
  assert.equal(job.applicationVisited,false);assert.equal(job.sourceScopeComplete,false);assert.equal(job.lifecycleCleanupAllowed,false)
 }
 assert.equal(calls.filter(x=>x.url.startsWith(api+'/job/')).length,43)
 assert.equal(calls.filter(x=>x.method==='POST').length,3)
 assert.ok(calls.some(x=>x.url===legalURL))
 assert.equal(readSourceObservationEvidence(jobs,lloyds.SOURCE).observedRecordCount,43)
 assert.equal(readSourceObservationEvidence(jobs,lloyds.SOURCE).companyIndiaTotal,null)
 const evidence=readInventoryEvidence(jobs);assert.equal(evidence.status,'coverage-gap');assert.equal(evidence.listingComplete,false);assert.equal(evidence.lifecycleCleanupAllowed,false)
 assert.equal(jobs.nativeQualificationEvidence.nativeHeldRecords.length,0)
 assert.equal(jobs.nativeQualificationEvidence.companyGlobalTotal,null)
})

const roleMutations=[
 ['missing native country despite Hyderabad listing',info=>{delete info.country;delete info.jobRequisitionLocation.country}],
 ['explicit foreign country despite Hyderabad listing',info=>{info.country={descriptor:'United Kingdom',alpha2Code:'GB'};info.jobRequisitionLocation.country={descriptor:'United Kingdom',alpha2Code:'GB'}}],
 ['conflicting role and requisition countries',info=>{info.jobRequisitionLocation.country={descriptor:'United Kingdom',alpha2Code:'GB'}}],
 ['unqualified additional placement country',info=>{info.additionalLocations=['London']}],
 ['different native title',info=>{info.title='A different published role'}],
 ['different native requisition',info=>{info.jobReqId='999999'}],
 ['different native site',info=>{info.jobPostingSiteId='LBG_External'}],
 ['different native role URL',info=>{info.externalUrl+='-other'}],
 ['different native posting identity',info=>{info.jobPostingId+='-other'}],
 ['missing full native criteria',info=>{info.jobDescription='<p>Listing summary only.</p>'}],
 ['invalid native calendar date',info=>{info.startDate='2026-02-30'}],
 ['native role no longer posted',info=>{info.posted=false}],
 ['native role unavailable to apply',info=>{info.canApply=false}],
]
for(const [label,mutate]of roleMutations)test(label+' stays held',async()=>{
 const fixture=clone();mutate(fixture.details[firstURL].jobPostingInfo)
 const {jobs}=await runFixture(fixture)
 assert.equal(jobs.length,42);assert.ok(!jobs.some(x=>x.jobId===firstID),'An unqualified native role must never acquire India/criteria from its listing')
 assert.equal(readSourceObservationEvidence(jobs,lloyds.SOURCE).observedRecordCount,43)
 assert.ok(jobs.nativeQualificationEvidence.nativeHeldRecords.length+jobs.nativeQualificationEvidence.nativeExclusions.length>=1)
 assert.ok(jobs.every(x=>x.lifecycleCleanupAllowed===false))
})
test('different legal employer is held without parent-company aliases',async()=>{
 const fixture=clone();fixture.details[firstURL].hiringOrganization.name='Lloyds Banking Group'
 const {jobs}=await runFixture(fixture);assert.equal(jobs.length,42);assert.ok(!jobs.some(x=>x.jobId===firstID))
})
test('unknown country for every role is a coverage gap, never an empty inventory',async()=>{
 const fixture=clone();for(const payload of Object.values(fixture.details)){delete payload.jobPostingInfo.country;delete payload.jobPostingInfo.jobRequisitionLocation.country}
 await assert.rejects(runFixture(fixture),error=>error.failureKind==='coverage_gap'&&error.lifecycleCleanupAllowed===false)
})
test('duplicate native listing identity fails before any role read',async()=>{
 const fixture=clone();fixture.pages[0].payload.jobPostings[1]=structuredClone(fixture.pages[0].payload.jobPostings[0])
 await assert.rejects(runFixture(fixture),/duplicate|unique/i)
})
test('reported native total cannot hide an incomplete last page',async()=>{
 const fixture=clone();fixture.pages[0].payload.total=44
 await assert.rejects(runFixture(fixture),/incomplete|count|inventory/i)
})
test('current corporate legal page cannot be replaced by a sibling name',async()=>{
 const fixture=clone();fixture.texts[legalURL]=fixture.texts[legalURL].replace('<h2>Lloyds Offshore Global Services Private Limited</h2>','<h2>Lloyds Banking Group</h2>')
 await assert.rejects(runFixture(fixture),/legal|employer/i)
})
test('new native configured default filters require fresh review before listing POST',async()=>{
 const fixture=clone();fixture.approot.defaultFilters={locations:['changed']}
 await assert.rejects(runFixture(fixture),/filter|configuration/i)
})
test('changed current whole client is data and cannot execute or authorize an endpoint',async()=>{
 const fixture=clone(),url=fixture.textAliases['https://wd3.myworkdaycdn.com/wday/asset/candidate-experience-jobs/cx-jobs.min.js']
 fixture.texts[url]+=';globalThis.__lloydsPublisherExecuted=true;'
 await assert.rejects(runFixture(fixture),/client|programme/i);assert.equal(globalThis.__lloydsPublisherExecuted,undefined)
})
test('HTTP403 from native detail is preserved exactly and no later detail is requested',async()=>{
 const failure=Object.assign(Error('Native HTTP403'),{status:403,httpStatus:403,abortRetries:true});let details=0
 await assert.rejects(runFixture(clone(),{beforeJSON:url=>{if(url.startsWith(api+'/job/')){details++;throw failure}}}),error=>error===failure&&error.status===403)
 assert.equal(details,1)
})
test('anonymous native reads prohibit redirects, stored credentials and automatic retries',async()=>{
 const requests=[]
 await runFixture(clone(),{beforeJSON:(url,options)=>requests.push({url,redirect:options.redirect,credentials:options.credentials,attempts:options.attempts,hasAnonymousHeader:Boolean(options.headers?.['X-CALYPSO-CSRF-TOKEN'])})})
 assert.equal(requests.length,47)
 for(const request of requests){assert.ok(request.url.startsWith(api+'/'));assert.equal(request.redirect,'manual');assert.equal(request.credentials,'omit');assert.equal(request.attempts,1);assert.equal(request.hasAnonymousHeader,true)}
})
