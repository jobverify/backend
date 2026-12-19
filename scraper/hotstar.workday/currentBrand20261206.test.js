import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {run} from './script.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-20261206.json.gz',import.meta.url))))
const replay=(replace)=>{
 const packets=structuredClone(fixture.responses),queues=new Map()
 for(const p of packets){const k=JSON.stringify([p.url,p.method,p.requestBody??null]);if(!queues.has(k))queues.set(k,[]);queues.get(k).push(p)}
 return {now:()=>fixture.capturedAt,fetchImpl:async(url,init={})=>{
  const p=queues.get(JSON.stringify([url,init.method??'GET',init.body??null]))?.shift();assert.ok(p,'Uncaptured request '+url)
  let body=Buffer.from(p.rawBodyBase64,'base64').toString('utf8')
  if(replace&&url.includes('/wday/cxs/')&&url.endsWith('_JR12622')){const payload=JSON.parse(body);payload.jobPostingInfo.jobDescription=replace(payload.jobPostingInfo.jobDescription);body=JSON.stringify(payload)}
  return Object.defineProperty(new Response(body,{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
 }}
}
test('current own JioHotstar role keeps high-impact individual-contributor wording without losing brand identity',async()=>{
 const jobs=await run(replay())
 assert.equal(jobs.length,85)
 const own=jobs.find(j=>j.jobId==='JR12622');assert.ok(own);assert.match(own.jobDescription,/for JioHotstar Entertainment/)
 assert.equal(own.sourceNativeLegalEmployer,'7018 Jiostar India Private Limited')
 assert.equal(own.sourceDetailComplete,true);assert.equal(own.sourceScopeComplete,false)
 assert.deepEqual(jobs[0].nativeCollectionEvidence.failures.map(f=>f.id),['JR12597'])
 assert.equal(jobs[0].nativeCollectionEvidence.closingInventoryMatches,true)
})
test('generic contributor wording cannot override an explicit competing-brand assignment',async()=>{
 const jobs=await run(replay(html=>html+'<p>This is a Star Sports role.</p>'))
 assert.equal(jobs.length,84);assert.ok(!jobs.some(j=>j.jobId==='JR12622'))
 assert.equal(jobs[0].nativeCollectionEvidence.failures.length,2)
})
