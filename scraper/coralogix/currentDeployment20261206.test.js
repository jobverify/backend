import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-native-20261206.json.gz',import.meta.url))))
const client='https://coralogix.com/_astro/careers-page.BOES0KCc.js'
const replay=(edit=(_url,html)=>html)=>{
 const counts=new Map(),reads=[]
 return{reads,options:{fetchPage:async url=>{
  reads.push(url);const index=counts.get(url)||0;counts.set(url,index+1)
  const response=fixture.responses.filter(row=>row.requestedUrl===url)[index]
  assert.ok(response,'Only separately captured current response '+url+' #'+index)
  return{status:response.status,url:response.url,html:edit(url,Buffer.from(response.bodyBase64,'base64').toString())}
 }}}
}

test('current Coralogix deployment follows its declared Comeet client and qualifies complete native India criteria and public inventory',async()=>{
 const io=replay(),jobs=await run(io.options),job=jobs.find(row=>row.jobId==='4D.169')
 assert.ok(job)
 assert.equal(job.country,'India')
 assert.match(job.jobDescription,/2\+ years in Observability/)
 assert.equal(job.nativeCriteriaTextComplete,true)
 assert.equal(job.sourceDetailComplete,true)
 assert.equal(job.sourceScopeComplete,true)
 assert.equal(job.postingDate,null)
 assert.equal(job.sourcePostingDateUnavailable,true)
 assert.equal(jobs.nativeCollectionEvidence.opening.length,58)
 assert.deepEqual(jobs.nativeCollectionEvidence.opening,jobs.nativeCollectionEvidence.closing)
 assert.equal(jobs.nativeCollectionEvidence.nativeDetailObservations.length,24)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(io.reads.length,33)
})

test('current Coralogix client cannot change employer tenant while retaining the declared asset name',async()=>{
 const io=replay((url,html)=>url===client?html.replace('/company/06.004/','/company/99.999/'):html)
 await assert.rejects(run(io.options),/inventory client contract/)
})

test('current Coralogix client cannot add unreviewed executable behavior',async()=>{
 const io=replay((url,html)=>url===client?html+';globalThis.unreviewed=true;':html)
 await assert.rejects(run(io.options),/inventory client contract/)
})

for(const[name,edit]of[
 ['a foreign remote applicant country',model=>{model.applicantLocationRequirements[0].name='US'}],
 ['an extra contradictory physical worksite',model=>{model.jobLocation={'@type':'Place',address:{'@type':'PostalAddress',addressCountry:'US'}}}],
 ['an invalid published calendar date',model=>{model.datePosted='2026-02-30T20:47:33Z'}],
])test('current Coralogix public role rejects '+name,async()=>{
 const io=replay((url,html)=>url.includes('/careers/co/')?html.replace(/(<script type="application\/ld\+json" id="job-ld">)([\s\S]*?)(<\/script>)/,(_all,start,raw,end)=>{const model=JSON.parse(raw);edit(model);return start+JSON.stringify(model)+end}):html)
 await assert.rejects(run(io.options),/current public/)
})
