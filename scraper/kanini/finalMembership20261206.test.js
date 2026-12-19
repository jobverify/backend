import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden,isCompleteScraperAttempt} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {cards} from './currentModels20261117.js'

// Reuse recorded bodies to simulate later membership reads. This is a regression
// fixture, not a claim that the old capture performed a third census.
const capture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/configured-current-20261206.json.gz',import.meta.url))))
const profile=JSON.parse(readFileSync(new URL('./currentProfile20261117.json',import.meta.url),'utf8'))
const provider=getScraperCatalog().find(row=>row.source==='kanini')
const firstIndiaId='2887000031418008'
const removeCards=(html,predicate)=>html.split(/(?=<div class="col-lg-3 col-md-6 padd-resp">)/)
 .filter(chunk=>!cards(chunk).some(predicate)).join('')
async function replay(edit=(packet)=>packet,calls=[]){
 let census=0
 const jobs=await createCatalogScraper(provider).run({requestIntervalMs:0,fetchImpl:async(url,init)=>{
  if(url===profile.corporate[0].url)census++
  const packet=capture.responses.find(row=>row.requestedUrl===url&&row.method===init.method&&row.requestBody===(init.body??null))
  assert.ok(packet,'Only captured first-party requests and exact native search bodies')
  assert.equal(createHash('sha256').update(packet.body).digest('hex'),packet.sha256)
  assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  calls.push({url,body:init.body??null,census})
  const changed=edit({...packet},census)
  return Object.defineProperty(new Response(changed.body,{status:changed.status,headers:changed.headers}),'url',{value:changed.url})
 }})
 return{jobs,calls}
}

test('Kanini takes a final complete census after all closing own criteria and application reads',async()=>{
 const {jobs,calls}=await replay(),audit=jobs.nativeCollectionEvidence
 assert.equal(calls.length,49)
 const lastDetail=calls.findLastIndex(row=>row.url.startsWith('https://kanini.com/jobs?job_id='))
 const lastQuestions=calls.findLastIndex(row=>row.url===profile.formAPI)
 const finalStart=calls.findIndex(row=>row.census===3)
 assert.ok(finalStart>lastDetail&&finalStart>lastQuestions)
 assert.deepEqual(calls.slice(finalStart).map(row=>row.url),[...profile.corporate.map(row=>row.url),...Array(4).fill(profile.listingClient.endpoint)])
 assert.equal(audit.closingInventoryAfterDetails,true)
 assert.deepEqual(audit.nativeFinalInventory.rows,audit.nativeOpeningInventory.rows)
 assert.equal(jobs.length,11);assert.equal(audit.nativeCountryUnknownRows,8)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

for(const change of ['removed-role','changed-held-role'])test('Kanini rejects '+change+' observed only after closing detail reads',async()=>{
 let mutated=false
 await assert.rejects(replay((packet,census)=>{
  if(census!==3||packet.requestedUrl!==profile.listingClient.endpoint||!packet.requestBody.includes('page=1&'))return packet
  let body
  if(change==='removed-role'){
   assert.ok(cards(packet.body).some(row=>row.id===firstIndiaId))
   body=removeCards(packet.body,row=>row.id===firstIndiaId)
   assert.ok(!cards(body).some(row=>row.id===firstIndiaId))
  }else{
   assert.match(packet.body,/2887000032884060/)
   body=packet.body.replaceAll('2887000032884060','2887000099999999')
  }
  mutated=true;return{...packet,body}
 }),/final native membership after closing criteria/)
 assert.equal(mutated,true)
})

test('Kanini only completes a stable configured inventory when every country and own India description qualifies',async()=>{
 const {jobs}=await replay(packet=>packet.requestedUrl===profile.listingClient.endpoint
  ?{...packet,body:removeCards(packet.body,row=>!row.country)}:packet)
 const audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs)
 assert.equal(jobs.length,11);assert.equal(audit.observedListingCount,17)
 assert.equal(audit.nativeCountryUnknownRows,0);assert.deepEqual(audit.coverageReasons,[])
 assert.equal(inventory.status,'complete-inventory');assert.equal(inventory.listingComplete,true)
 assert.equal(inventory.reportedTotal,17);assert.equal(inventory.indiaFacetCount,11)
 assert.ok(jobs.every(job=>job.sourceScopeComplete&&job.sourceListingComplete))
 assert.equal(isCompleteScraperAttempt(assessSoftFailureAcquisition(provider,jobs).runnerOutcome),true)
})

test('Kanini never certifies final membership when the final census is denied',async()=>{
 const calls=[]
 await assert.rejects(replay((packet,census)=>census===3?{...packet,status:403}:packet,calls),error=>{
  assert.equal(error.httpStatus,403);assert.equal(error.abortRetries,true);return true
 })
 assert.equal(calls.length,43)
})

test('Kanini preserves a nonzero foreign census when the complete India inventory is empty',async()=>{
 const foreignHTML=capture.responses.slice(3,6).map(packet=>removeCards(packet.body,row=>!row.country||row.country==='India')).join('')
 assert.equal(cards(foreignHTML).length,6)
 const {jobs}=await replay(packet=>packet.requestedUrl===profile.listingClient.endpoint
  ?{...packet,body:packet.requestBody.includes('page=1&')?foreignHTML:''}:packet)
 const inventory=readInventoryEvidence(jobs)
 assert.equal(jobs.length,0);assert.equal(inventory.status,'complete-inventory')
 assert.equal(inventory.reportedTotal,6);assert.equal(inventory.indiaFacetCount,0)
 assert.equal(inventory.listingComplete,true)
})

test('Kanini verifies an empty configured source only after three terminal censuses',async()=>{
 const {jobs,calls}=await replay(packet=>packet.requestedUrl===profile.listingClient.endpoint?{...packet,body:''}:packet)
 const inventory=readInventoryEvidence(jobs)
 assert.equal(jobs.length,0);assert.equal(inventory.status,'verified-empty')
 assert.equal(inventory.reportedTotal,0);assert.equal(inventory.indiaFacetCount,0)
 assert.equal(calls.filter(row=>row.url===profile.listingClient.endpoint).length,3)
 assert.equal(jobs.nativeCollectionEvidence.closingInventoryAfterDetails,true)
})

test('Kanini still holds a known-country source when one own India description contains unqualified criteria',async()=>{
 const {jobs}=await replay(packet=>{
  if(packet.requestedUrl===profile.listingClient.endpoint)return{...packet,body:removeCards(packet.body,row=>!row.country)}
  if(packet.requestedUrl==='https://kanini.com/jobs?job_id='+firstIndiaId){
   assert.match(packet.body,/<span id="spandesc">/)
   return{...packet,body:packet.body.replace('<span id="spandesc">','<span id="spandesc"><img src="required-criteria.png" alt="Additional mandatory requirements">')}
  }
  return packet
 })
 assert.equal(jobs.length,10);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.deepEqual(jobs.nativeCollectionEvidence.coverageReasons,['native-criteria-format-unqualified'])
 assert.ok(jobs.every(job=>job.sourceScopeComplete===false))
})
