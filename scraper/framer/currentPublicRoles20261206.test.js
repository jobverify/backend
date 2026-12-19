import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-public-roles-20261206.json.gz',import.meta.url))))
const surface='https://www.framer.com/careers/',detail=surface+'senior-backend-engineer'
const replay=async(transform=body=>body,options={})=>{
 const calls=[],counts=new Map()
 try{await run({requestIntervalMs:0,maxRequests:16,maxPages:16,maxDetails:16,...options,fetchImpl:async(url)=>{
  calls.push(url);const count=(counts.get(url)||0)+1;counts.set(url,count)
  const row=fixture.responses.find(r=>r.requestedURL===url);assert.ok(row,'Only current captured publisher routes: '+url)
  const response=new Response(transform(row.body,url,count),{status:options.denyAt===url?429:200,headers:{'content-type':row.contentType}})
  Object.defineProperty(response,'url',{value:row.finalURL});return response
 }})}catch(error){return {error,calls}}
 assert.fail('Unknown country and missing application routes retain a coverage failure')
}
test('registered Framer extracts nine full native role pages without inventing country or application targets',async()=>{
 const {error,calls}=await replay()
 assert.equal(error.code,'CURRENT_NATIVE_SCOPE_UNRESOLVED')
 assert.equal(error.recruitmentObservations.nativeRecords,9)
 const records=error.nativeCollectionEvidence.records
 assert.equal(records.length,9);assert.ok(records.every(row=>row.sourceDescription.length>1000&&row.sourceNativeCountry===null&&row.applyUrl===null))
 assert.equal(records.filter(row=>row.location==='Remote').length,8)
 assert.equal(records.filter(row=>row.location==='Amsterdam').length,1)
 assert.equal(error.nativeCollectionEvidence.publicInventoryComplete,false)
 assert.equal(error.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
 assert.equal(calls.filter(url=>url===surface).length,2)
})
test('hidden open-role table cannot establish the listing',async()=>{
 const {error}=await replay((body,url)=>url===surface?body.replace('data-framer-name="Open Roles Table"','hidden data-framer-name="Open Roles Table"'):body)
 assert.match(error.message,/active current role table/)
})
test('conflicting detail publisher identity fails before role acceptance',async()=>{
 const {error}=await replay((body,url)=>url===detail?body.replace('property="og:site_name" content="Framer"','property="og:site_name" content="Another Employer"'):body)
 assert.match(error.message,/current native page identity/)
})
test('hidden description container cannot inherit visible title or footer text',async()=>{
 const {error}=await replay((body,url)=>url===detail?body.replace('class="framer-5k6ufp" data-framer-name="Content"','class="framer-5k6ufp" hidden data-framer-name="Content"'):body)
 assert.match(error.message,/active full role description/)
})
test('same-count closing location changes invalidate the inventory read',async()=>{
 const {error}=await replay((body,url,count)=>url===surface&&count===2?body.replace('>Amsterdam</p>','>India</p>'):body)
 assert.match(error.message,/closing role inventory changed/)
})
test('a declared listing above the request budget fails before a partial detail walk',async()=>{
 const {error,calls}=await replay(body=>body,{maxRequests:5})
 assert.match(error.message,/declared role count exceeds/);assert.equal(calls.length,1)
})
test('an active iframe is retained as an unresolved additional channel',async()=>{
 const {error}=await replay((body,url)=>url===surface?body.replace('</body>','<iframe src="https://example.com/careers"></iframe></body>'):body)
 assert.match(error.message,/additional active recruitment frame/)
})
test('a native detail rate limit stops the remaining inventory traversal',async()=>{
 const {error,calls}=await replay(body=>body,{denyAt:detail})
 assert.equal(error.status,429);assert.equal(error.abortRetries,true);assert.deepEqual(calls,[surface,detail])
})
