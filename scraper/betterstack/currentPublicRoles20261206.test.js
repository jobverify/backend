import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-public-roles-20261206.json.gz',import.meta.url))))
const surface='https://betterstack.com/careers',detail=surface+'/fullstack-engineer'
const replay=async(transform=body=>body,options={})=>{
 const calls=[],counts=new Map()
 try{await run({requestIntervalMs:0,maxRequests:16,maxPages:16,maxDetails:16,...options,fetchImpl:async(url)=>{
  calls.push(url);const count=(counts.get(url)||0)+1;counts.set(url,count)
  const row=fixture.responses.find(r=>r.requestedURL===url);assert.ok(row,'Only current captured publisher routes: '+url)
  const response=new Response(transform(row.body,url,count),{status:options.denyAt===url?429:200,headers:{'content-type':row.contentType}})
  Object.defineProperty(response,'url',{value:row.finalURL});return response
 }})}catch(error){return {error,calls}}
 assert.fail('Unknown native country must retain the coverage failure')
}
test('registered Better Stack extracts all eight full active role pages and retains their country hold',async()=>{
 const {error,calls}=await replay()
 assert.equal(error.code,'CURRENT_NATIVE_SCOPE_UNRESOLVED')
 assert.equal(error.recruitmentObservations.nativeRecords,8)
 assert.equal(error.nativeCollectionEvidence.records.length,8)
 assert.ok(error.nativeCollectionEvidence.records.every(row=>row.sourceDescription.length>1000&&row.sourceNativeCountry===null&&row.location==='Remote (North America & Europe)'))
 assert.equal(error.nativeCollectionEvidence.records[0].title,'/^Full-?stack Engineer$/i')
 assert.equal(error.nativeCollectionEvidence.publicInventoryComplete,false)
 assert.equal(error.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
 assert.equal(calls.filter(url=>url===surface).length,2)
 assert.equal(calls.includes(surface+'/engineering'),false)
})
test('a hidden current openings section cannot supply roles',async()=>{
 const {error}=await replay((body,url)=>url===surface?body.replace('data-careers-open-roles','hidden data-careers-open-roles'):body)
 assert.match(error.message,/active current openings/)
})
test('a role identity conflict cannot supply another employer detail',async()=>{
 const {error}=await replay((body,url)=>url===detail?body.replace("content='https://betterstack.com/careers/fullstack-engineer'","content='https://other.example/careers/fullstack-engineer'"):body)
 assert.match(error.message,/current native page identity/)
})
test('inert full description is not accepted from the selected role',async()=>{
 const {error}=await replay((body,url)=>url===detail?body.replace('<div data-careers-role-text>','<div hidden data-careers-role-text>'):body)
 assert.match(error.message,/active full role description/)
})
test('a same-count closing title change cannot be called stable',async()=>{
 const {error}=await replay((body,url,count)=>url===surface&&count===2?body.replace('>Network Engineer</span>','>Different Engineer</span>'):body)
 assert.match(error.message,/closing role inventory changed/)
})
test('declared details above the runtime limit remain unresolved',async()=>{
 const {error,calls}=await replay(body=>body,{maxDetails:3})
 assert.match(error.message,/declared role count exceeds/);assert.equal(calls.length,1)
})
test('an active iframe does not disappear from the native surface checks',async()=>{
 const {error}=await replay((body,url)=>url===surface?body.replace('</body>','<iframe src="https://example.com/careers"></iframe></body>'):body)
 assert.match(error.message,/additional active recruitment frame/)
})
test('a native detail rate limit stops before any later detail or closing request',async()=>{
 const target=surface+'/network-engineer', {error,calls}=await replay(body=>body,{denyAt:target})
 assert.equal(error.status,429);assert.equal(error.abortRetries,true);assert.equal(calls.at(-1),target)
 assert.equal(calls.filter(url=>url===target).length,1);assert.equal(calls.length,4)
})
