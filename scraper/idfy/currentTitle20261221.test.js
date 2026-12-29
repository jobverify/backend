import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import * as source from './script.js'
import {hydrateTurboHireJobs} from '../../scraper-support/utils/turboHireDetails.js'
import {decodeNativeEntities} from '../../scraper-support/utils/activeNativeHtml.js'

const bytes=readFileSync(new URL('./test-data/current-listing-20261221.json',import.meta.url))
const payload=JSON.parse(bytes), target='3b560972-04ce-487c-9c3d-6e5974f703d9'
const native=payload.Result.find(row=>row.JobId===target)
const normalize=value=>decodeNativeEntities(value).replace(/\s+/g,' ').trim()
const selected=()=>source.extractPublicJobs(payload).find(row=>row.jobId===target)
const detailURL=source.API_BASE_URL+'/api/publicjobs/'+target+'?fieldVisibility=CareerPage'
function invoke({jobs=[selected()],opening=structuredClone(payload),fetchJson}={}){
  return hydrateTurboHireJobs({source:source.SOURCE,orgId:source.ORG_ID,employer:source.COMPANY,origin:source.ORIGIN,
    apiBaseUrl:source.API_BASE_URL,boardUrl:source.BOARD_URL,payload:opening,jobs,fetchJson,
    headers:{},listingUrl:source.FILTERED_JOBS_URL,listingRequest:{method:'POST'},now:()=> '2026-12-21T02:58:00.000Z'})
}

test('genuine current listing retains its exact original bytes and native punctuation',()=>{
  assert.equal(bytes.length,61856)
  assert.equal(createHash('sha256').update(bytes).digest('hex'),'3c1523a1f6696b088522c786336d9b758dbaf069f9841d9677c2d52c95cb9fd5')
  assert.equal(payload.Total,32);assert.equal(payload.Result.length,32)
  assert.equal(native.JobTitle,'Associate Director \u2013 PreSales')
})

test('all genuine selected native titles preserve the verifier identity representation',()=>{
  const jobs=source.extractPublicJobs(payload)
  assert.equal(jobs.length,32)
  for(const job of jobs){const row=payload.Result.find(value=>value.JobId===job.jobId)
    assert.equal(job.title,normalize(row.JobTitle));assert.equal(job.sourceUrl,source.ORIGIN+'/job/publicjobs/'+row.JobIdObfuscated)}
})

test('genuine en-dash title reaches its exact uncaptured native detail boundary',async()=>{
  const calls=[], boundary=new Error('Uncaptured original full detail; this test proves identity mapping only')
  await assert.rejects(invoke({fetchJson:async url=>{calls.push(url);throw boundary}}),error=>error===boundary)
  assert.deepEqual(calls,[detailURL])
})

test('ordinary native title representations use the same existing identity decoder',()=>{
  for(const title of ['Engineer - Platform','Director \u2014 Engineering','Lead &#x2013; Platform','Research &amp; Development',
    '  Engineer\u00a0  Platform  ','Director &rsquo;Engineering&lsquo;']){
    const projected=structuredClone(payload);projected.Result[0].JobTitle=title
    assert.equal(source.extractPublicJobs(projected)[0].title,normalize(title))
  }
})

test('a caller-altered native title remains rejected before any detail request',async()=>{
  let requests=0
  await assert.rejects(invoke({jobs:[{...selected(),title:'Associate Director - PreSales'}],
    fetchJson:async()=>{requests++;throw new Error('Must not read')}}),/selected role is outside the current native listing/)
  assert.equal(requests,0)
})

test('role ID and public URL contradictions still fail before any detail request',async()=>{
  for(const change of [{jobId:'another-role'},{sourceUrl:'https://other.invalid/job'}]){
    let requests=0
    await assert.rejects(invoke({jobs:[{...selected(),...change}],fetchJson:async()=>{requests++}}),/selected role is outside/)
    assert.equal(requests,0)
  }
})

test('genuine listing employer, duplicate identity and total guards remain strict',async()=>{
  for(const mutate of [value=>{value.Result[0].OrgDetails.OrgID='another-employer'},
    value=>{value.Result[1].JobId=value.Result[0].JobId},value=>{value.Total++}]){
    const opening=structuredClone(payload);mutate(opening);let requests=0
    await assert.rejects(invoke({opening,fetchJson:async()=>{requests++}}),error=>error.incompleteScope===true&&error.abortRetries===true)
    assert.equal(requests,0)
  }
})

test('a conflicting detail title is not normalized into agreement',async()=>{
  let requests=0
  await assert.rejects(invoke({jobs:[{...selected(),title:normalize(native.JobTitle)}],fetchJson:async url=>{
    requests++;assert.equal(url,detailURL);return {...structuredClone(native),JobTitle:'Associate Director - PreSales'}
  }}),/detail role, title or employer contradicts/)
  assert.equal(requests,1)
})

test('a detail transport error remains fatal and never triggers a closing read',async()=>{
  const failure=Object.assign(new Error('Current transport failure'),{status:503}),calls=[]
  await assert.rejects(invoke({jobs:[{...selected(),title:normalize(native.JobTitle)}],fetchJson:async url=>{
    calls.push(url);throw failure
  }}),error=>error===failure)
  assert.deepEqual(calls,[detailURL])
})
