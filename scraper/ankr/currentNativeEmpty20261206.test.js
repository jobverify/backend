import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {verifyCurrentRegisteredCompletion} from '../riotgames.workday/currentCompletionTestSupport.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-native-empty-20261206.json.gz',import.meta.url))))
const [home,board,polyglot,translation,client]=fixture.responses
const replay=async(transform=body=>body)=>{
 const calls=[],counts=new Map()
 const jobs=await run({now:()=>new Date(fixture.observedAt),requestIntervalMs:0,maxRequests:16,maxPages:8,fetchImpl:async url=>{
  calls.push(url);const count=(counts.get(url)||0)+1;counts.set(url,count)
  const row=fixture.responses.find(r=>r.requestedURL===url)||fixture.beforeResponses.find(r=>r.requestedURL===url)
  assert.ok(row,'Only captured public declarations may be fetched: '+url)
  const response=new Response(transform(row.body,url,count),{status:row.status,headers:{'content-type':row.contentType}})
  Object.defineProperty(response,'url',{value:row.finalURL});return response
 }})
 return {jobs,calls}
}
const boardChange=mutate=>(body,url,count)=>url===board.requestedURL?mutate(body,count):body

test('registered Ankr resolves its current bound simple portal empty contract and stable closing reads',async()=>{
 const {jobs,calls}=await replay(),evidence=readInventoryEvidence(jobs)
 assert.deepEqual(calls,[home,board,polyglot,translation,client,home,board,polyglot,translation,client].map(r=>r.requestedURL))
 assert.equal(jobs.length,0);assert.equal(evidence.status,'verified-empty');assert.equal(evidence.reportedTotal,0)
 assert.equal(evidence.listingComplete,true);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(jobs.nativeCollectionEvidence.emptyState.englishText,"Sorry, we don't currently have any open positions.")
 assert.equal(jobs.nativeCollectionEvidence.declaration.nativePublisher,'Ankr PBC')
 assert.equal(jobs.nativeCollectionEvidence.declaration.legalRelationshipInferred,false)
 assert.match(jobs.nativeCollectionEvidence.declaration.descriptionExcerpt,/Asphere/)
})
test('Ankr complete public empty inventory survives registered provider and runner diagnostics',async()=>{
 const {jobs}=await replay();verifyCurrentRegisteredCompletion(jobs,'ankr',fixture.observedAt,0)
})
test('the current corporate careers handoff is required',async()=>{
 await assert.rejects(replay((body,url)=>url===home.requestedURL?body.replaceAll('https://ankr-pbc.breezy.hr/','https://other.breezy.hr/'):body),/current corporate careers handoff/)
})
test('the native employer heading and canonical must agree with the current bound account',async()=>{
 await assert.rejects(replay(boardChange(body=>body.replaceAll('Ankr PBC','Another Employer'))),/native employer identity/)
})
test('a no-positions marker in an inactive section cannot prove empty inventory',async()=>{
 await assert.rejects(replay(boardChange(body=>body.replace('class="positions-container"','class="positions-container" hidden'))),/active unconditional empty contract/)
})
test('a conditional empty section is unresolved even if its token is present',async()=>{
 await assert.rejects(replay(boardChange(body=>body.replace('class="positions-container"','class="positions-container" v-if="loaded"'))),/active unconditional empty contract/)
})
test('a current role contradicts the empty state',async()=>{
 await assert.rejects(replay(boardChange(body=>body.replace('</body>','<a href="/p/current-india-role">Engineer, India</a></body>'))),/additional public vacancy or channel/)
})
test('a current listing filter or pagination cannot inherit an unfiltered empty proof',async()=>{
 await assert.rejects(replay(boardChange(body=>body.replace('</body>','<a href="?page=2">Next</a></body>'))),/additional public vacancy or channel/)
})
test('the current publisher translation, not a guessed token meaning, defines the empty state',async()=>{
 await assert.rejects(replay((body,url)=>url===translation.requestedURL?body.replace("Sorry, we don't currently have any open positions.",'Loading open positions...'):body),/reviewed native program contract changed/)
})
test('changed native loading behavior cannot inherit the reviewed static inventory contract',async()=>{
 await assert.rejects(replay((body,url)=>url===client.requestedURL?body+'\nfetch("/api/positions");':body),/reviewed native program contract changed/)
})
test('an additional declared native inventory program requires renewed contract review',async()=>{
 await assert.rejects(replay(boardChange(body=>body.replace('</body>','<script src="https://assets-cdn.breezy.hr/breezy-portal/javascripts/v3/positions.js?v=new"></script></body>'))),/additional native program declaration/)
})
test('a disappearing native empty marker during closing read refuses completeness',async()=>{
 await assert.rejects(replay(boardChange((body,count)=>count===2?body.replace('%LABEL_NO_POSITIONS%','Loading...'):body)),/active unconditional empty contract/)
})
