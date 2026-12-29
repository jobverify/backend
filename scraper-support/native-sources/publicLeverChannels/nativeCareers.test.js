import assert from 'node:assert/strict'
import test from 'node:test'
import {createPublicLeverSource, PUBLIC_LEVER_PROFILES} from './nativeCareers.js'
import {replayNative, withReplayClock} from '../../../scraper/netomi/fixtures/replayNative20261115.js'
import {createIonicScraper} from '../../../scraper/ionic/script.js'
import {createVeryGoodSecurityIndiaScraper} from '../../../scraper/verygoodsecurityindia/script.js'
import {getScraperCatalog,createCatalogScraper} from '../../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../../scraper-support/utils/inventoryEvidence.js'
globalThis.fetch=async()=>{throw Error('Only immutable original entities; network/DB/website execution prohibited')}
// Retain the historical shared collector's contract; its absent original corpus
// remains an explicit file-load failure in these cases, never a fabricated replay.
const createNetomiScraper = options => createPublicLeverSource(PUBLIC_LEVER_PROFILES.netomi, options)

for(const [source,create] of [['netomi',createNetomiScraper],['verygoodsecurityindia',createVeryGoodSecurityIndiaScraper]])test(source+' retains every original native own model and complete criteria before selection',async()=>{
 const {fixture,replay}=await import('./fixtureReplay.js')
 const r=replay(),jobs=await create().run(r.options),oracle=fixture.oracle[source]
 assert.equal(r.audits.length,1,'A detached awaited complete audit is required')
 const audit=r.audits[0];assert.equal(audit.observations.length,oracle.records.length)
 for(const row of oracle.records){
  const job=audit.observations.find(j=>j.jobId===row.id);assert.ok(job)
  assert.deepEqual(job.sourceNativeRecord,row.originalNative)
  assert.deepEqual(job.sourceNativeJobPosting,row.originalSchema)
  for(const fact of row.criteriaFacts)assert.ok(job.jobDescription.includes(fact),source+' full original criteria '+row.id)
  for(const [key,value]of Object.entries(row.expectedFields))assert.deepEqual(job[key],value,key)
  for(const [key,value]of Object.entries(row.expectedGeography))assert.deepEqual(job[key],value,key)
  if(source==='verygoodsecurityindia')assert.deepEqual(job.sourceNativeLocationCountryCorroborations,row.expectedCountryCorroborations)
 }
 assert.equal(audit.sourceScopeComplete,false);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 if(source==='netomi'){
  assert.equal(jobs.length,0);assert.equal(audit.closing.publisherQualified,false)
  assert.ok(audit.observations.every(j=>j.sourceCurrentNativePostingIdentityQualified===false))
 }else{
  assert.equal(audit.opening.publisherQualified,true)
  assert.equal(audit.closing.publisherQualified,true)
  assert.equal(audit.closing.nativeGroupedCollectionComplete,true)
  assert.deepEqual(audit.closing.originalCurrentNativeRoutes.map(row=>row.path),['/careers','/careers/engineering'])
  assert.ok(audit.observations.every(row=>row.sourceCurrentNativePostingIdentityQualified))
  const expected=oracle.records.filter(row=>!row.expectedGeography.sourceNativeCountryConflict&&(row.expectedGeography.country==='India'||row.expectedGeography.sourceCountryScopeUnresolved))
  assert.deepEqual(jobs.map(row=>row.jobId),expected.map(row=>row.id))
  assert.deepEqual(audit.opening.originalNativeGroupedFeed,oracle.originalGroupedFeed)
  assert.deepEqual(audit.closing.originalNativeGroupedFeed,oracle.originalGroupedFeed)
  assert.ok(r.requests.includes('https://www.verygoodsecurity.com/careers/engineering'))
 }
})
test('Ionic failed proxy is retained as unavailable selected channel without an empty-feed claim',async()=>{
 const {fixture,replay}=await import('./fixtureReplay.js')
 const r=replay(),jobs=await createIonicScraper().run(r.options);assert.equal(jobs.length,0)
 assert.equal(r.audits.length,1);const audit=r.audits[0]
 for(const phase of ['opening','closing']){
  assert.deepEqual(audit[phase].originalNativeProxy,fixture.oracle.ionic.originalProxy)
  assert.equal(audit[phase].nativeListingComplete,false)
  assert.equal(audit[phase].nativeFeedUnavailable,true)
 }
 assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.authoritativeSourceTotal,null)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
test('registered metadata retains current verification and the actual configured country scopes',()=>{
 for(const [source,scope]of [['netomi','Global'],['ionic','Global'],['verygoodsecurityindia','India']]){
  const provider=getScraperCatalog().find(p=>p.source===source);assert.ok(provider)
  assert.equal(provider.countryFilter,scope);assert.equal(provider.verifiedOn,source==='verygoodsecurityindia'?'2026-12-29':null)
  assert.equal(provider.verifiedPublicJobCount,null);assert.equal(provider.verifiedIndiaJobCount,null)
  assert.equal(provider.sourceScopeComplete,false);assert.equal(provider.lifecycleCleanupAllowed,false)
 }
})
test('actual registered dispatch exposes genuine Netomi native text pairs while corporate and missing closing stay held',async t=>{
 const p=getScraperCatalog().find(p=>p.source==='netomi'),r=replayNative()
 const jobs=await withReplayClock(t,()=>createCatalogScraper(p).run(r.options))
 assert.equal(jobs.length,8);assert.equal(r.audits.length,1);assert.equal(r.audits[0].observations.length,21)
 assert.match(p.modulePath,/netomi[\\/]nativeText20261115\.js$/)
 assert.equal(r.audits[0].corporateBindingQualified,false)
 assert.equal(r.audits[0].formalLegalEntityQualified,false)
 assert.equal(r.audits[0].issues.length,1)
 assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
 assert.ok(r.calls.every(row=>!row.replayReuse))
})
