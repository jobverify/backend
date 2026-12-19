import assert from 'node:assert/strict'
import test,{before,after} from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createBoeingIndiaScraper,extractSearchResults,extractJobDetail,SEARCH_RESULTS_URL,HOMEPAGE_URL} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden,isCompleteScraperAttempt} from '../../scraper-support/utils/inventoryEvidence.js'
import {parseCurrentBoeingListing} from './currentCollection20261206.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const realFetch=globalThis.fetch
before(()=>{globalThis.fetch=async()=>{throw Error('Tests must not make network requests')}})
after(()=>{globalThis.fetch=realFetch})
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/native-20261206.json.gz',import.meta.url))))
const html=url=>Buffer.from(fixture.packets.find(p=>p.url===url).bodyBase64,'base64').toString()
test('the genuine India board retains its fifth multi-location card for detail qualification',()=>{
 const cards=extractSearchResults(html(SEARCH_RESULTS_URL))
 assert.equal(cards.length,5)
 assert.ok(cards.some(card=>card.jobId==='104134689200'))
 assert.equal(cards.find(card=>card.jobId==='104134689200').country,null)
})
const packets=new Map(fixture.packets.map(packet=>[packet.url,packet]))
const replay=(mutate=(url,body)=>body,options={})=>{
 const calls=[],counts=new Map()
 const fetchImpl=async(url,init)=>{
  calls.push({url,init});const packet=packets.get(url);assert.ok(packet,'Undeclared request '+url)
  const count=(counts.get(url)??0)+1;counts.set(url,count)
  const body=mutate(url,Buffer.from(packet.bodyBase64,'base64').toString(),count)
  return Object.defineProperty(new Response(body,{status:packet.status,headers:packet.headers}),'url',{value:packet.responseURL})
 }
 return{calls,fetchImpl,run:()=>createBoeingIndiaScraper(options).run({fetchImpl,requestIntervalMs:0,now:()=> '2026-12-06T09:00:00.000Z'})}
}
test('current registered acquisition visits all five cards and retains the native location conflict',async()=>{
 const transport=replay(),jobs=await transport.run()
 assert.equal(jobs.length,4)
 const multi=jobs.find(job=>job.jobId==='104134689200');assert.ok(multi)
 assert.equal(multi.country,'India');assert.equal(multi.city,'Chandigarh')
 assert.deepEqual(multi.nativeJobPosting.jobLocation.map(place=>place.address.addressCountry),['United States','India'])
 assert.match(multi.jobDescription,/Must possess a current US Passport/)
 assert.match(multi.jobDescription,/U\.S\. Citizenship Required/)
 assert.match(multi.jobDescription,/Employer will not sponsor/)
 assert.equal(multi.sourceApplicationQualificationComplete,false)
 assert.ok(jobs.every(job=>job.sourceDetailComplete&&job.jobDescription.length>1000))
 const audit=jobs.nativeCollectionEvidence
 assert.equal(audit.observedListingCount,5);assert.equal(audit.candidateDetails,5)
 assert.equal(audit.extractedDetailJobs,4);assert.equal(audit.failures.length,1)
 assert.equal(audit.failures[0].nativeJobId,'104079895456')
 assert.equal(audit.failures[0].failureKind,'native-location-conflict')
 assert.equal(audit.closingInventoryMatches,true);assert.equal(audit.finalInventoryReadAfterDetails,true)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(transport.calls.length,17)
 assert.ok(transport.calls.every(call=>call.init.method==='GET'&&call.init.credentials==='omit'&&call.init.redirect==='manual'))
 assert.equal(transport.calls.some(call=>call.url.includes('myworkdayjobs')),false)
})
test('genuine multi-location detail cannot turn the first US workplace into India',()=>{
 const cards=extractSearchResults(html(SEARCH_RESULTS_URL)),card=cards.find(card=>card.jobId==='104134689200')
 assert.ok(card)
 const job=extractJobDetail(html(card.sourceUrl),card)
 assert.equal(job.country,'India');assert.equal(job.city,'Chandigarh')
 assert.ok(job.locations.includes('Ridley Park, Pennsylvania, United States'))
 assert.ok(job.locations.includes('Chandigarh, India'))
})
const multiURL=fixture.packets.find(p=>p.url.includes('/job/ridley-park/')).url
const mutateSchema=(body,change)=>body.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/,(all,start,json,end)=>{
 const value=JSON.parse(json);change(value);return start+JSON.stringify(value)+end
})
test('current card parsing accepts reordered active attributes without losing any raw locations',()=>{
 const body=html(SEARCH_RESULTS_URL).replaceAll('class="search-results__job-link" href=','data-reviewed="test" href=')
  .replaceAll('data-job-id="','class="search-results__job-link" data-job-id="')
 assert.equal(parseCurrentBoeingListing(body).cards.length,5)
})
for(const [name,change,reason]of[
 ['unknown native eligibility',s=>{s.applicantLocationRequirements={country:'US'}},'native-schema-unqualified'],
 ['unknown country',s=>{s.jobLocation[1].address.addressCountry=null},'native-country-unqualified'],
 ['contradictory Indian state',s=>{s.jobLocation[1].address.addressRegion='Kerala'},'native-location-conflict'],
 ['description disagreement',s=>{s.description+='<p>Additional requirement</p>'},'native-criteria-conflict'],
 ['invalid native date',s=>{s.datePosted='2026-02-30'},'native-publication-date-conflict'],
])test('retains and holds '+name,async()=>{
 const jobs=await replay((url,body)=>url===multiURL?mutateSchema(body,change):body).run()
 assert.equal(jobs.length,3)
 const row=jobs.nativeCollectionEvidence.closingDetails.find(r=>r.listing.sourceUrl===multiURL)
 assert.equal(row.reason,reason);assert.equal(row.job,null);assert.equal(jobs.some(j=>j.sourceUrl===multiURL),false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('foreign-only detail cannot inherit India from the country-filtered route',async()=>{
 const jobs=await replay((url,body)=>url===multiURL?mutateSchema(body,s=>{s.jobLocation=s.jobLocation.slice(0,1)}):body).run()
 assert.equal(jobs.length,3);assert.equal(jobs.nativeCollectionEvidence.exclusions.length,1)
 assert.equal(jobs.nativeCollectionEvidence.exclusions[0].id,'104134689200')
})
for(const [name,change]of[
 ['employer',s=>{s.hiringOrganization.name='Unrelated'}],
 ['title',s=>{s.title='Unrelated'}],
 ['role URL',s=>{s.url='https://unrelated.example/job'}],
 ['requisition ID',s=>{s.identifier.value='JR999999'}],
])test('rejects native '+name+' identity changes',async()=>{
 await assert.rejects(replay((url,body)=>url===multiURL?mutateSchema(body,change):body).run(),/identity|title|requisition/i)
})
for(const target of ['https://user@boeing.wd1.myworkdayjobs.com/','https://unrelated.example/'])test('rejects application destination '+target,async()=>{
 await assert.rejects(replay((url,body)=>url===multiURL?body.replaceAll('https://boeing.wd1.myworkdayjobs.com/',target):body).run(),/application identity/i)
})
test('inert detail content cannot provide employer or role evidence',async()=>{
 await assert.rejects(replay((url,body)=>url===multiURL?'<!--'+body+'-->':body).run(),/canonical|identity/i)
})
test('closing-only changes to the complete description prevent a stale result',async()=>{
 await assert.rejects(replay((url,body,n)=>url===multiURL&&n===2?body.replaceAll('Must possess a current US Passport','Must possess a current Australian Passport'):body).run(),/closing native full criteria/i)
})
test('the final inventory is checked after closing details',async()=>{
 await assert.rejects(replay((url,body,n)=>url===SEARCH_RESULTS_URL&&n===3?body.replace('Experienced ATE Mechanical Design Engineer','Changed role title'):body).run(),/final native membership/i)
})
test('missing and duplicate current cards cannot satisfy the advertised total',async()=>{
 await assert.rejects(replay((url,body)=>url===SEARCH_RESULTS_URL?body.replaceAll('data-total-job-results="5"','data-total-job-results="6"'):body).run(),/totals|reconcile/i)
 await assert.rejects(replay((url,body)=>url===SEARCH_RESULTS_URL?body.replaceAll('104134689200','99961853824'):body).run(),/duplicate/i)
})
test('zero maxJobs is unbounded; a positive limit remains an explicit sample',async()=>{
 assert.equal((await replay(undefined,{maxJobs:0}).run()).length,4)
 const jobs=await replay(undefined,{maxJobs:1}).run()
 assert.equal(jobs.length,1);assert.equal(jobs.nativeCollectionEvidence.limited,true)
 assert.equal(jobs.nativeCollectionEvidence.observedListingCount,5)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
test('invalid pagination bounds start no requests',async()=>{
 const transport=replay(undefined,{maxPages:0});await assert.rejects(transport.run(),/page limit/)
 assert.equal(transport.calls.length,0)
})
for(const status of[403,429])test('HTTP '+status+' is typed and terminal without retry or alternative-origin reads',async()=>{
 const calls=[]
 await assert.rejects(createBoeingIndiaScraper().run({fetchImpl:async(url,init)=>{
  calls.push({url,init});return Object.defineProperty(new Response('Unavailable',{status,headers:{'content-type':'text/html'}}),'url',{value:url})
 },requestIntervalMs:0}),error=>error.httpStatus===status&&error.abortRetries===true)
 assert.equal(calls.length,1);assert.equal(calls[0].url,HOMEPAGE_URL)
})
test('caller cancellation retains the exact reason and starts no request',async()=>{
 const controller=new AbortController(),reason=Object.freeze({opaque:'caller'});controller.abort(reason)
 let calls=0
 await assert.rejects(createBoeingIndiaScraper().run({signal:controller.signal,fetchImpl:async()=>{calls++;throw Error('unexpected')},requestIntervalMs:0}),error=>error===reason)
 assert.equal(calls,0)
})
test('registered runner retains all five observations, four extracted descriptions and the cleanup hold',async()=>{
 const transport=replay(),provider=getScraperCatalog().find(p=>p.source==='boeingindia')
 const jobs=await createCatalogScraper(provider).run({fetchImpl:transport.fetchImpl,requestIntervalMs:0,now:()=> '2026-12-06T09:00:00.000Z'})
 const assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(jobs.length,4);assert.equal(assessment.runnerOutcome.rawRecords,5)
 assert.equal(assessment.runnerOutcome.success,true);assert.equal(assessment.runnerOutcome.partial,true)
 assert.equal(isCompleteScraperAttempt(assessment.runnerOutcome),false)
 assert.equal(assessment.runnerOutcome.detailHealth.nativeCollections[0].countsReconciled,true)
 assert.deepEqual(assessment.cleanupOptions,{replaceExisting:false})
})
