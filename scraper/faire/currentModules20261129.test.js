import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {CAREERS,faireAssets,faireBindings,runNativeFaire} from './native.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-native-http-20261129.json.gz',import.meta.url))))
const profile=fixture.profile,packets=new Map(fixture.packets.map(row=>[row.url,row]))
const body=url=>Buffer.from(packets.get(url).bodyBase64,'base64').toString('utf8')
const replay=()=>{
 const calls=[]
 return {calls,options:{transport:async(url,{signal})=>{
  signal.throwIfAborted();calls.push(url)
  const row=packets.get(url)
  assert.ok(row,'Only the current declared programme and four already bound public GET feeds may be read: '+url)
  return {url:row.finalUrl,status:row.status,headers:row.headers,body:Buffer.from(row.bodyBase64,'base64'),bodyComplete:true}
 }}}
}
test.beforeEach(t=>t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected unmocked Faire network')}))

test('genuine current Faire frame,61 programmes and four public feeds retain complete original bytes',()=>{
 assert.equal(fixture.packets.length,66)
 assert.equal(profile.programmes.length,61)
 for(const row of fixture.packets){
  const bytes=Buffer.from(row.bodyBase64,'base64')
  assert.equal(bytes.length,row.bodyBytes)
  assert.equal(createHash('sha256').update(bytes).digest('hex'),row.sha256)
  assert.equal(row.method,'GET');assert.equal(row.status,200);assert.equal(row.finalUrl,row.url)
 }
 assert.deepEqual(fixture.alignment.map(row=>[row.token,row.observedRecords,row.allNativeIdsAlign]),[['faire',71,true],['faireconsultants',0,true]])
})

test('current Faire carrier selects its exact moved careers page and statically connected 69641 shared programme',()=>{
 assert.deepEqual(faireAssets(body(CAREERS)),{page:profile.pageURL,shared:profile.sharedURL})
})

test('current whole programme sources preserve the existing exported component to two read-only account bindings',()=>{
 const bindings=faireBindings(body(profile.pageURL),body(profile.sharedURL),{page:profile.pageURL,shared:profile.sharedURL})
 assert.deepEqual(bindings.map(row=>[row.nativeWorkType,row.boardToken]),[['EMPLOYMENT','faire'],['CONSULTANT','faireconsultants']])
 assert.deepEqual(bindings.map(row=>row.bindingEvidence.matchedLinks),[
  ['https://boards-api.greenhouse.io/v1/boards/faire/departments'],
  ['https://boards-api.greenhouse.io/v1/boards/faireconsultants/departments'],
 ])
})

test('current Faire reads the finite programme graph and preserves71 observations separately from zero returned India rows',async()=>{
 const transport=replay(),jobs=await runNativeFaire(transport.options)
 assert.equal(jobs.length,0)
 assert.equal(transport.calls.length,66)
 assert.deepEqual(new Set(transport.calls),new Set(fixture.packets.map(row=>row.url)))
 const observation=readSourceObservationEvidence(jobs,'faire')
 assert.equal(observation.observedRecordCount,71);assert.equal(observation.observedVacancyCount,71)
 assert.equal(observation.sourceScopeComplete,false);assert.equal(observation.companyGlobalTotal,null);assert.equal(observation.companyIndiaTotal,null)
 const audit=jobs.nativeCollectionEvidence
 assert.equal(audit.browserRenderingQualified,false);assert.equal(audit.dynamicHTTPHandlerQualified,false)
 assert.equal(audit.applicationQualified,false);assert.equal(audit.nativeClosingReconciled,false)
 assert.equal(audit.companyInventoryComplete,false);assert.equal(audit.lifecycleCleanupAllowed,false)
 assert.equal(audit.scopes.length,2)
 for(const scope of audit.scopes){
  assert.deepEqual(scope.nativeJobsPayload,JSON.parse(body(scope.jobsURL)))
  assert.deepEqual(scope.nativeDepartmentsPayload,JSON.parse(body(scope.departmentsURL)))
 }
 const inventory=readInventoryEvidence(jobs)
 assert.equal(inventory.listingComplete,false);assert.equal(inventory.reportedTotal,null);assert.equal(inventory.indiaFacetCount,null)
 assert.notEqual(inventory.status,'verified-empty');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('caller cap zero performs no current Faire reads and keeps observed inventory unknown',async()=>{
 const transport=replay(),jobs=await runNativeFaire({...transport.options,maxJobs:0})
 assert.equal(transport.calls.length,0);assert.equal(jobs.length,0)
 assert.equal(readSourceObservationEvidence(jobs,'faire'),null)
 assert.equal(jobs.nativeCollectionEvidence.observedRecordCount,null)
 assert.equal(jobs.nativeCollectionEvidence.observedVacancyCount,null)
 assert.equal(readInventoryEvidence(jobs).reportedTotal,null)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
