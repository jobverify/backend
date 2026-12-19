import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-migration-20261206.json.gz',import.meta.url))))
const PAGE='https://bytexl.ai/careers'
async function replay(change=(row)=>row){
 const calls=[],counts=new Map()
 const jobs=await run({fetchPage:async url=>{
  calls.push(url);const count=(counts.get(url)||0)+1;counts.set(url,count)
  const row=fixture.responses.find(r=>r.requestedUrl===(url==='https://bytexl.com/'?'https://bytexl.ai/':url));assert.ok(row,'Undeclared read '+url)
  const current=change({...row},url,count)
  return {status:current.status,url:current.finalUrl,html:current.body}
 },fetchText:async()=>{throw Error('Legacy text reader must not run for the migrated current site')}})
 return {jobs,calls}
}
test('the current redirected homepage resolves its careers link on the new publisher domain',async()=>{
 const {jobs,calls}=await replay()
 assert.equal(jobs.length,1);assert.equal(calls[1],PAGE);assert.ok(!calls.includes('https://bytexl.com/careers'))
 assert.equal(jobs.nativeCollectionEvidence.observedNativeRecords,3);assert.equal(jobs.nativeCollectionEvidence.unknownCountryRecords,2)
})
test('native India country and complete criteria are retained without replacing the source title or inventing dates',async()=>{
 const {jobs}=await replay(),job=jobs[0]
 assert.equal(job.title,'Learning and Development Manager');assert.equal(job.country,'India');assert.equal(job.city,null)
 assert.match(job.location,/^Across India/);assert.match(job.jobDescription,/Learning Development Executive/)
 assert.match(job.jobDescription,/Qualifications:.*Bachelor's degree/s)
 assert.equal(job.postingDate,null);assert.equal(job.closingDate,null)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.ok(job.applyUrl.startsWith('https://bytexl.ai/cdn-cgi/l/email-protection#'))
})
test('country words in mission text or footer cannot qualify an unspecified role country',async()=>{
 const {jobs}=await replay(),audit=jobs.nativeCollectionEvidence
 assert.equal(audit.currentDetails.length,3)
 assert.deepEqual(audit.currentDetails.filter(r=>!r.country).map(r=>r.id),['content-lead-ai-engineering','senior-account-manager'])
})
test('a mismatched active detail heading is held rather than replaced with the listing title',async()=>{
 const {jobs}=await replay((row,url)=>url.endsWith('/learning-development-manager')?{...row,body:row.body.replace(/(<h1\b[^>]*>)Learning and Development Manager/, '$1Another Role')}:row)
 assert.equal(jobs.length,0);assert.match(jobs.nativeCollectionEvidence.heldRecords.at(-1).reason,/title/)
})
test('hidden native qualifications cannot establish a complete description',async()=>{
 const {jobs}=await replay((row,url)=>url.endsWith('/learning-development-manager')?{...row,body:row.body.replace(/<h2([^>]*)>Qualifications:/,'<h2 hidden$1>Qualifications:')}:row)
 assert.equal(jobs.length,0);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('a changed closing listing is rejected',async()=>{
 await assert.rejects(replay((row,url,count)=>url===PAGE&&count===2?{...row,body:row.body.replaceAll('/careers/learning-development-manager','/careers/another-role')}:row),/closing/)
})
for(const status of [403,429])test('a current native HTTP'+status+' stops before another detail or closing request',async()=>{
 const calls=[]
 await assert.rejects(run({fetchPage:async url=>{
  calls.push(url);if(url.endsWith('/senior-account-manager'))return {status,url,html:'unavailable'}
  const row=fixture.responses.find(r=>r.requestedUrl===(url==='https://bytexl.com/'?'https://bytexl.ai/':url));assert.ok(row)
  return {status:row.status,url:row.finalUrl,html:row.body}
 }}),error=>error.status===status&&error.abortRetries)
 assert.ok(calls.at(-1).endsWith('/senior-account-manager'));assert.ok(!calls.some(url=>url.endsWith('/learning-development-manager')))
})
