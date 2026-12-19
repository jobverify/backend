import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run,extractOpenRoles} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-inventory-20261206.json.gz',import.meta.url))))
const page=fixture.responses[0],demo=fixture.responses.find(r=>r.requestedUrl.endsWith('/demo.js'))
async function replay(transform=body=>body){
 const calls=[],counts=new Map()
 const jobs=await run({now:()=>fixture.observedAt,fetchText:async url=>{
  calls.push(url);const count=(counts.get(url)||0)+1;counts.set(url,count)
  const row=fixture.responses.find(r=>r.requestedUrl===url);assert.ok(row,'Uncaptured or undeclared read: '+url)
  return transform(row.body,url,count)
 }})
 return {jobs,calls}
}
test('current Cloudstrats cards and relative detail links are extracted without inventing India locations',()=>{
 const cards=extractOpenRoles(page.body)
 assert.equal(cards.length,5);assert.deepEqual(cards.map(r=>r.detailUrl),[1,2,3,4,5].map(id=>'https://cloudstrats.ai/job/'+id+'/'))
 assert.equal(cards[0].title,'Cloud Engineer');assert.equal(cards[0].employmentType,'Full-Time')
})
test('current full descriptions are observed while every missing native country remains held',async()=>{
 const {jobs,calls}=await replay(),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,0);assert.equal(audit.observedNativeRecords,5)
 assert.equal(audit.fullCriteriaRecords,3);assert.equal(audit.unknownCountryRecords,5)
 // Tender Coordinator's Requirements section contains only an unrelated link;
 // HR Intern has no Requirements section. Preserve their descriptions without
 // treating either section as complete native required criteria.
 assert.deepEqual(audit.currentDetails.filter(r=>!r.fullCriteria).map(r=>r.id),['4','5'])
 assert.match(audit.currentDetails[3].description,/Practical knowledge of excel/)
 assert.equal(audit.currentDetails[0].postingDate,'2025-03-11T00:00:00.000Z')
 assert.match(audit.currentDetails[0].description,/Bachelor.*degree in Computer Science/)
 assert.equal(audit.currentDetails[0].country,null)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.deepEqual(calls,[page.requestedUrl,demo.requestedUrl,...[1,2,3,4,5].map(id=>'https://cloudstrats.ai/job/'+id+'/'),page.requestedUrl,demo.requestedUrl])
})
test('current native title and application identity must agree with the linked role',async()=>{
 const {jobs}=await replay((body,url)=>url.endsWith('/job/1/')?body.replace('href="/apply/1/"','href="/apply/2/"'):body)
 assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(r=>r.id==='1'&&/identity/.test(r.reason)))
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('an unreviewed visibility/loading program cannot make hidden job markup authoritative',async()=>{
 await assert.rejects(replay((body,url)=>url===demo.requestedUrl?body+'\nfetch("/other-jobs");':body),/program/)
})
test('closing card membership changes cannot pass as a complete observed list',async()=>{
 await assert.rejects(replay((body,url,count)=>url===page.requestedUrl&&count===2?body.replaceAll('/job/5/','/job/6/').replaceAll('/apply/5/','/apply/6/'):body),/closing/)
})
test('a changed native title is held instead of reusing the listing title',async()=>{
 const {jobs}=await replay((body,url)=>url.endsWith('/job/1/')?body.replace('<h2>Cloud Engineer</h2>','<h2>Another Role</h2>'):body)
 assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(r=>r.id==='1'&&/title/.test(r.reason)))
})
test('a rate-limited detail stops the run before any later request',async()=>{
 const calls=[]
 await assert.rejects(run({fetchText:async url=>{
  calls.push(url);if(url.endsWith('/job/2/'))throw Object.assign(Error('HTTP 429'),{status:429,abortRetries:true})
  const row=fixture.responses.find(r=>r.requestedUrl===url);assert.ok(row);return row.body
 }}),error=>error.status===429)
 assert.equal(calls.at(-1),'https://cloudstrats.ai/job/2/');assert.ok(!calls.includes('https://cloudstrats.ai/job/3/'))
})
