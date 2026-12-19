import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { run } from './script.js'

const capture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/deployment-20261206/native-capture.json.gz',import.meta.url))))
const nativeClient='https://static.zohocdn.com/recruit/javascript/career-website-common.67c9938d709580c6a75f8bc7b6538152.js'
function replay(change=(text)=>text){let index=0;return{get reads(){return index},fetchImpl:async(url,init)=>{
 // Unit-only final census reuses the original closing board; fresh live proof is separate.
 const row=capture.responses[index++]||(index===19&&url==='https://genworx.zohorecruit.com/jobs/Careers'?capture.responses.findLast(packet=>packet.requestedUrl===url):null)
 assert.ok(row,'bounded captured current requests');assert.equal(url,row.requestedUrl)
 assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
 const text=change(Buffer.from(row.bodyBase64,'base64').toString(),row,index)
 return Object.defineProperty(new Response(text,{status:row.status,headers:row.headers}),'url',{value:row.responseUrl})
}}}

test('Genworx current release retains full native rows, criteria and application models across independent closing reads',async()=>{
 assert.equal(capture.synthetic,false);assert.equal(capture.responses.length,18)
 const r=replay(),jobs=await run({fetchImpl:r.fetchImpl,requestIntervalMs:0})
 assert.equal(r.reads,19);assert.equal(jobs.length,2);assert.equal(jobs[0].jobId,'802719000002492042')
 assert.match(jobs[0].jobDescription,/Five to eight years in B2B marketing/)
 assert.equal(jobs[0].country,'India');assert.equal(jobs[0].city,'Chennai')
 assert.deepEqual(jobs[0].nativeApplicationModel.meta.validation_rules,[])
 const evidence=jobs.nativeCollectionEvidence
 assert.equal(evidence.observedListingCount,2);assert.equal(evidence.closingFullNativeInventoryMatch,true)
 assert.deepEqual(evidence.nativeOpeningInventory,evidence.nativeClosingInventory)
 assert.equal(evidence.failures.length,0)
 assert.equal(evidence.sourceScopeComplete,true);assert.equal(evidence.applicationValidationQualified,false)
 assert.equal(evidence.browserEquivalenceComplete,false);assert.equal(evidence.lifecycleCleanupAllowed,true)
 assert.equal(evidence.companyIndiaTotal,null)
})

test('Genworx current release still rejects unreviewed native executable bytes',async()=>{
 const r=replay((text,row)=>row.requestedUrl===nativeClient?text+';window.changedHiring=true;':text)
 await assert.rejects(run({fetchImpl:r.fetchImpl,requestIntervalMs:0}),/finite current employer\/client original/)
 assert.equal(r.reads,5)
})

test('Genworx current deployment retains whole inline program validation',async()=>{
 const r=replay((text,row)=>row.requestedUrl==='https://genworx.zohorecruit.com/jobs/Careers'?text.replace('var _cookieConsentConfig = {enabled: true};','var _cookieConsentConfig = {enabled: false};'):text)
 await assert.rejects(run({fetchImpl:r.fetchImpl,requestIntervalMs:0}),/whole native executable program profile changed/)
 assert.equal(r.reads,4)
})

test('Genworx closing application validation-rule changes remain terminal',async()=>{
 const r=replay((text,row,index)=>index===16?text.replace('"validation_rules":[]','"validation_rules":[{"unexpected":"required"}]'):text)
 await assert.rejects(run({fetchImpl:r.fetchImpl,requestIntervalMs:0}),/whole closing native vacancy\/criteria\/question\/metadata model changed/)
 assert.equal(r.reads,18)
})
