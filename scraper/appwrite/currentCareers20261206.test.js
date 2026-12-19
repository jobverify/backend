import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {verifyCurrentRegisteredCompletion} from '../riotgames.workday/currentCompletionTestSupport.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-careers-20261206.json.gz',import.meta.url))))
const page='https://appwrite.io/company',moduleURL=fixture.responses[1].requestedURL
const replay=async(transform=body=>body)=>{
 const calls=[],counts=new Map()
 const jobs=await run({now:()=>new Date(fixture.observedAt),requestIntervalMs:0,fetchImpl:async url=>{
  calls.push(url);const count=(counts.get(url)||0)+1;counts.set(url,count)
  const index=url===page?(count===1?0:2):url===moduleURL?(count===1?1:3):-1
  const row=index<0?fixture.beforeResponses.find(r=>r.requestedURL===url):fixture.responses[index]
  assert.ok(row,'Only current captured requests admitted: '+url)
  const response=new Response(transform(row.body,{url,count,index}),{status:row.status,headers:{'content-type':row.contentType}})
  Object.defineProperty(response,'url',{value:row.finalURL});return response
 }})
 return {jobs,calls}
}

test('registered Appwrite source verifies the current authored public empty list and stable renderer',async()=>{
 const {jobs,calls}=await replay(),e=readInventoryEvidence(jobs)
 assert.deepEqual(calls,[page,moduleURL,page,moduleURL]);assert.equal(jobs.length,0)
 assert.equal(e.status,'verified-empty');assert.equal(e.firstParty,true);assert.equal(e.listingComplete,true)
 assert.equal(e.reportedTotal,0);assert.equal(e.indiaFacetCount,0);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,true)
 assert.equal(jobs.nativeCollectionEvidence.rendererEvidence.arrayLength,0)
})
test('complete Appwrite public inventory survives registered metadata and runner completion classification',async()=>{
 const {jobs}=await replay();verifyCurrentRegisteredCompletion(jobs,'appwrite',fixture.observedAt,0)
})
test('a nonempty current native renderer cannot inherit the SSR empty message',async()=>{
 await assert.rejects(replay((body,{url})=>url===moduleURL?body.replace('const $=[]','const $=[{id:"new-role"}]'):body),/native careers array is not empty/)
})
test('a later native array mutation cannot be mistaken for an immutable empty list',async()=>{
 await assert.rejects(replay((body,{url})=>url===moduleURL?body.replace('const $=[],Ae=','const $=[];$.push({id:"late-role"});const Ae='):body),/native careers array has additional references/)
})
test('an inactive careers section cannot establish an authoritative empty inventory',async()=>{
 await assert.rejects(replay((body,{url})=>url===page?body.replace('id="careers"','id="careers" hidden'):body),/active careers section missing/)
})
test('an additional active job board prevents a complete public empty result',async()=>{
 await assert.rejects(replay((body,{url})=>url===page?body.replace('No open roles right now.','No open roles right now.</p><a href="https://jobs.ashbyhq.com/appwrite">View open jobs</a><p>'):body),/additional current recruitment channel/)
})
test('a current async loader with new work remains unresolved',async()=>{
 await assert.rejects(replay((body,{url})=>url===moduleURL?body.replace('var Fe=async({context:e})=>{}','var Fe=async({context:e})=>{await fetch("/jobs")}'):body),/current company loader is not empty/)
})
test('a changed closing renderer cannot be accepted from the opening empty state',async()=>{
 await assert.rejects(replay((body,{url,count})=>url===moduleURL&&count===2?body.replace('const $=[]','const $=[{id:"closing-role"}]'):body),/native careers array is not empty/)
})
test('an empty phrase elsewhere cannot replace the current careers module declaration',async()=>{
 await assert.rejects(replay((body,{url})=>url===page?body.replaceAll(moduleURL,'https://unbound.example/company.js'):body),/current company module declaration missing/)
})
