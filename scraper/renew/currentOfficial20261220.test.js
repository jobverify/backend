import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {run,createReNewScraper} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {CORPORATE_CAREERS_URL} from '../renewpower/publishedLinkedIn.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('../renewpower/test-data/current-official-20261220.json.gz',import.meta.url))))
const LIST='https://careers.renew.com/search/?createNewAlert=false&q=&locationsearch='
test.beforeEach(t=>t.mock.timers.enable({apis:['Date'],now:Date.parse(fixture.capturedAt)}))
function replay(edit=packet=>packet.body){
 let count=0
 const options={now:()=>fixture.capturedAt,requestIntervalMs:0,collectionBudgetMs:90000,fetchImpl:async(url,init)=>{
  const packet=fixture.packets[count++];assert(packet,'No request outside the complete captured traversal')
  assert.equal(url,packet.url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
  return Object.defineProperty(new Response(edit(packet),{status:packet.status,headers:packet.headers}),'url',{value:packet.responseURL})
 }}
 return{options,count:()=>count}
}

test('the sole ReNew registration declares the current official source and unknown company totals',()=>{
 const providers=getScraperCatalog().filter(provider=>provider.source==='renew');assert.equal(providers.length,1)
 const provider=providers[0];assert.equal(provider.companyName,'ReNew');assert.equal(provider.companyCareerPage,LIST)
 assert.equal(provider.atsPlatform,'successfactors');assert.equal(provider.verifiedOn,'2026-12-20')
 assert.equal(provider.verifiedLiveActiveJobCount,null);assert.equal(provider.verifiedLiveIndiaJobCount,null)
})

test('registered ReNew default retains full official roles, criteria holds and source-matched observations',async()=>{
 const provider=getScraperCatalog().find(value=>value.source==='renew'),capture=replay()
 const jobs=await createCatalogScraper(provider).run(capture.options),audit=jobs.nativeCollectionEvidence
 assert.equal(capture.count(),161);assert.equal(jobs.length,63);assert.equal(audit.source,'renew')
 assert.equal(audit.observedListingCount,64);assert.equal(audit.failures.length,1)
 assert.equal(audit.failures[0].id,'57064644');assert.equal(audit.failures[0].reason,'native-role-criteria-unavailable')
 assert.equal(audit.nativeOpeningInventory.rows.length,64);assert.equal(audit.nativeClosingInventory.rows.length,64)
 assert.equal(audit.nativeFinalCensus.rows.length,64);assert.equal(audit.retainedResponses.length,161)
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
 assert.ok(jobs.every(job=>job.source==='renew'&&job.company==='ReNew'&&job.nativeEmployer==='ReNew'&&job.country==='India'&&job.sourceDetailComplete&&job.sourceDescriptionInspected&&!job.sourceScopeComplete&&!job.lifecycleCleanupAllowed))
 assert.ok(jobs.every(job=>job.sourceDescription===job.nativeDetailModel.descriptionHTML&&job.jobDescription===job.nativeDetailModel.descriptionText))
 assert.equal(jobs[0].nativeCollectionEvidence,audit)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
 const observed=readSourceObservationEvidence(jobs,'renew');assert.equal(observed.observedVacancyCount,64);assert.equal(observed.companyIndiaTotal,null)
 assert.equal(readSourceObservationEvidence(jobs,'renewpower'),null)
 const assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(assessment.runnerOutcome.success,true);assert.equal(assessment.runnerOutcome.partial,true);assert.equal(assessment.eligibleJobs,20)
 assert.equal(assessment.runnerOutcome.detailHealth.nativeCollections[0].sourceMatches,true)
 assert.equal(assessment.cleanupOptions.replaceExisting,false)
})

test('factory result caps retain all official held evidence and cannot authorize cleanup',async()=>{
 const capture=replay(),jobs=await createReNewScraper({maxJobs:2}).run(capture.options)
 assert.equal(capture.count(),161);assert.equal(jobs.length,2);assert.equal(jobs.nativeCollectionEvidence.source,'renew')
 assert.equal(jobs.nativeCollectionEvidence.failures.filter(row=>row.reason==='caller-result-cap').length,61)
 assert.equal(jobs.nativeCollectionEvidence.observedListingCount,64);assert.equal(readSourceObservationEvidence(jobs,'renew').observedVacancyCount,64)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
})

test('an already-aborted ReNew run makes no request',async()=>{
 const capture=replay(),owner=new AbortController();owner.abort()
 await assert.rejects(run({...capture.options,signal:owner.signal}),error=>error.name==='AbortError');assert.equal(capture.count(),0)
})

test('an all-held official result remains a ReNew error with all raw observations and no empty inventory',async()=>{
 const capture=replay(packet=>{
  if(packet.url!==LIST&&!packet.url.includes('/tile-search-results/'))return packet.body
  let body=packet.body
  const doc=readNativeDocument(body,{sourceRanges:true})
  for(const node of doc.nodes(node=>node.attrs.id?.endsWith('section-country-value')).reverse()){
   body=body.slice(0,node.sourceOpenEnd)+'ZZ'+body.slice(node.sourceCloseStart)
  }
  return body
 })
 await assert.rejects(run(capture.options),error=>{
  assert.match(error.message,/no qualified current India rows/)
  const audit=error.nativeCollectionEvidence
  assert.equal(audit.source,'renew');assert.equal(audit.observedListingCount,64);assert.equal(audit.extractedDetailJobs,0)
  assert.equal(audit.failures.length,64);assert.equal(audit.lifecycleCleanupAllowed,false)
  assert.equal(audit.companyIndiaTotal,null);return true
 })
 assert.equal(capture.count(),161)
})

test('explicit historical published transport still delegates without becoming the default',async()=>{
 const checkpoint=new Error('Explicit historical transport checkpoint'),calls=[]
 await assert.rejects(run({fetchPublishedText:async url=>{calls.push(url);throw checkpoint}}),error=>error===checkpoint)
 assert.deepEqual(calls,[CORPORATE_CAREERS_URL])
})

test('explicit legacy HTML transport remains available for archived parser consumers',async()=>{
 const checkpoint=new Error('Explicit legacy transport checkpoint'),calls=[]
 await assert.rejects(run({fetchText:async url=>{calls.push(url);throw checkpoint}}),error=>error===checkpoint)
 assert.deepEqual(calls,[LIST])
})
