import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {RECRUITMENT_OBSERVATIONS} from '../../scraper-support/utils/verifiedRecruitment.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-native-20261219.json.gz',import.meta.url))))
const provider=getScraperCatalog().find(p=>p.source==='factsetresearchsystems')
async function replay(t,options={},allowError=false){
  const calls=[],occurrences=new Map()
  const fetchImpl=async(input,init={})=>{
    const url=String(input?.url??input),method=init.method||'GET',body=init.body??null
    const key=JSON.stringify([url,method,body]),candidates=fixture.originalResponses.filter(p=>p.url===url&&p.method===method&&p.requestBody===body)
    const occurrence=occurrences.get(key)||0,p=candidates[occurrence]
    assert.ok(p,'Only genuine captured responses permit this subset replay: '+key)
    occurrences.set(key,occurrence+1);calls.push(p.ordinal)
    assert.equal(init.credentials,'omit');assert.deepEqual(Object.fromEntries(new Headers(init.headers)),p.requestHeaders)
    const bytes=Buffer.from(fixture.entities[p.sha256],'base64')
    assert.equal(bytes.length,p.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),p.sha256)
    return Object.defineProperties(new Response(bytes,{status:p.status,headers:p.headers}),{url:{value:p.responseURL},redirected:{value:p.redirected}})
  }
  t.mock.method(globalThis,'fetch',fetchImpl)
  try{
    const jobs=await createCatalogScraper(provider).run({fetchImpl,requestIntervalMs:0,sourceTimeoutMs:180000,now:()=>fixture.capturedAt,...options})
    return{jobs,calls,observed:jobs[RECRUITMENT_OBSERVATIONS]}
  }catch(error){if(!allowError)throw error;return{error,calls,observed:error.recruitmentObservations}}
}
test('registered default hydrates the genuine 23-candidate cohort within its 96-read source budget',async t=>{
  const {jobs,calls,observed}=await replay(t)
  assert.equal(jobs.length,fixture.expected.indiaJobs)
  assert.equal(calls.length,60)
  assert.equal(observed.nativeRecords,23)
  assert.deepEqual(observed.unresolved,[])
  assert.deepEqual(observed.exclusions.map(({reason,country})=>({reason,country})),fixture.expected.exclusions)
  for(const job of jobs){
    assert.equal(job.sourceDetailComplete,true);assert.equal(job.country,'India')
    assert.equal(job.company,'30097 FactSet Systems India Private Limited')
    assert.equal(job.jobDescription,job.nativeSourceRecord.jobPostingInfo.jobDescription)
    assert.equal(job.sourceNativeClosingContext.eachFullRoleRechecked,true)
    assert.equal(job.sourceNativeClosingContext.allSelectedListingPagesRechecked,true)
    assert.equal(job.sourceScopeComplete,false);assert.equal(job.lifecycleCleanupAllowed,false)
  }
  assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
for(const cap of[1,20])test('registered source preserves caller maxDetails '+cap+' and the resulting scope hold',async t=>{
  const {jobs,calls,observed}=await replay(t,{maxDetails:cap})
  assert.equal(jobs.length,cap)
  assert.ok(observed.unresolved.some(p=>(typeof p==='string'?p:p.reason)==='native-detail-budget-reached'))
  assert.ok(calls.length<60)
  for(const job of jobs){assert.equal(job.sourceDetailComplete,true);assert.equal(job.sourceNativeClosingContext.eachFullRoleRechecked,true);assert.equal(job.lifecycleCleanupAllowed,false)}
  assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
test('registered source preserves a caller request budget and does not qualify an unclosed role',async t=>{
  const {jobs,error,calls,observed}=await replay(t,{maxRequests:8},true)
  assert.equal(calls.length,8)
  assert.equal(jobs?.length??0,0)
  assert.equal(observed.requestCount,8)
  assert.equal(observed.sourceScopeComplete,false)
  assert.equal(observed.lifecycleCleanupAllowed,false)
  assert.ok(error||observed.unresolved.length||observed.failures.length)
})
