import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/handoff-20261206.json.gz',import.meta.url))))
const careers='https://www.cashfree.com/careers/'
const frame='<iframe src="https://careers.kula.ai/cashfree?jobs=true"'
const replay=(edit=(_url,html)=>html)=>{
 const counts=new Map()
 return{fetchPage:async url=>{
  const index=counts.get(url)||0;counts.set(url,index+1)
  const response=fixture.responses.filter(page=>page.requestedUrl===url)[index]
  assert.ok(response,'Only independently captured current response '+url+' #'+index)
  return{url:response.url,status:response.status,html:edit(url,Buffer.from(response.bodyBase64,'base64').toString())}
 }}
}

test('captured six-read Cashfree handoff retains36 native India roles while linked-role closure evidence is absent',async()=>{
 const jobs=await run(replay())
 assert.equal(jobs.length,36)
 assert.ok(jobs.every(job=>job.country==='India'&&job.sourceNativeAccountId===1291&&job.sourceDetailComplete))
 assert.equal(jobs.find(job=>job.jobId==='69888')?.title,'Associate Director Enterprise Business - Hunting (Mumbai)')
 assert.equal(readInventoryEvidence(jobs).reportedTotal,36)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 const audit=jobs[0].nativeCollectionEvidence
 assert.equal(audit.corporateDeclaredRoleIds.length,34)
 assert.equal(audit.corporateNativeMembershipMatches,false)
 assert.equal(audit.closingInventoryMatches,true)
 assert.equal(audit.failures.filter(row=>row.stage==='corporate-linked-role').length,9)
 assert.equal(audit.failures.filter(row=>row.stage==='corporate-sales-navigation').length,1)
 assert.ok(audit.failures.every(row=>row.message.includes('Only independently captured current response')))
})

for(const [name,change]of[
 ['foreign Kula tenant',html=>html.replace(frame,'<iframe src="https://careers.kula.ai/another-employer?jobs=true"')],
 ['foreign frame host',html=>html.replace(frame,'<iframe src="https://foreign.example/cashfree?jobs=true"')],
 ['duplicate same-account iframe',html=>html.replace(frame,frame+'></iframe>'+frame)],
])test('current Cashfree dual handoff rejects a '+name,async()=>{
 await assert.rejects(run(replay((url,html)=>url===careers?change(html):html)),/handoff contract/)
})
