import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,isCompleteScraperAttempt,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/inventory-20261206.json.gz',import.meta.url))))
const provider=getScraperCatalog().find(row=>row.source==='imtf')
const board='https://apply.workable.com/imtf/jobs.md',own='https://apply.workable.com/api/v2/accounts/imtf/jobs/'
const markdown=code=>'https://apply.workable.com/imtf/jobs/view/'+code+'.md'
const stale='https://apply.workable.com/imtf/j/6A5764CB0F'
async function replay(edit=(_packet,body)=>body,options={}){
 const calls=[],counts=new Map()
 const jobs=await createCatalogScraper(provider).run({...options,transport:async(url,init)=>{
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const packet=fixture.responses.find(row=>row.requestedURL===url)
  assert.ok(packet,'Only recorded declared native public URLs: '+url)
  const body=Buffer.from(packet.bodyBase64,'base64')
  assert.equal(createHash('sha256').update(body).digest('hex'),packet.sha256)
  const count=(counts.get(url)??0)+1;counts.set(url,count);calls.push({url,count,fresh:init.headers['Cache-Control']==='no-cache'})
  const changed=edit(packet,body.toString('utf8'),count)
  const fields=typeof changed==='string'?{body:Buffer.from(changed)}:changed
  return {...packet,body,...fields,receivedBodyBytes:fields.body?.length??body.length}
 }})
 return{jobs,calls}
}
const nativeIndia=(packet,body)=>{
 if(packet.requestedURL!==board&&!packet.requestedURL.includes('A2C3F4DE30'))return body
 return body.replaceAll('Casablanca','Bengaluru').replaceAll('Morocco','India').replaceAll('"countryCode":"MA"','"countryCode":"IN"')
}

test('IMTF completes all six current native vacancies and verifies zero India jobs without confusing corporate summaries with native criteria',async()=>{
 const {jobs,calls}=await replay(),audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs)
 assert.equal(jobs.length,0);assert.equal(inventory.status,'complete-inventory')
 assert.equal(inventory.reportedTotal,6);assert.equal(inventory.indiaFacetCount,0)
 assert.equal(inventory.listingComplete,true);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(isCompleteScraperAttempt(assessSoftFailureAcquisition(provider,jobs).runnerOutcome),true)
 assert.equal(audit.observedNativeListingCount,6);assert.equal(audit.nativeObservations.length,6)
 assert.equal(audit.sourceScopeComplete,true);assert.equal(audit.wholeCompanyScope,false)
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
 assert.deepEqual(audit.unavailableCorporateReferences.map(row=>row.shortcode).sort(),['6A5764CB0F','E90526054F'])
 assert.ok(audit.unavailableCorporateReferences.every(row=>row.closingUnavailableVerified===true))
 assert.ok(audit.alignmentGaps.some(row=>row.nativePublicURLShortcode==='40AEB306B4'&&row.field==='workplace'&&row.listingRaw==='Hybrid'&&row.nativeRaw==='on_site'))
 assert.ok(calls.findLastIndex(row=>row.url===board)>calls.findLastIndex(row=>row.url.startsWith(own)))
 assert.ok(calls.filter(row=>row.url===stale).length===2)
 assert.ok(audit.nativeObservations.every(row=>row.closingConsistent&&row.applicationVisited===false))
})

test('IMTF returns a full India vacancy present only on the employer-advertised native board',async()=>{
 const {jobs}=await replay(nativeIndia),inventory=readInventoryEvidence(jobs)
 assert.equal(jobs.length,1);assert.equal(jobs[0].nativePublicURLShortcode,'A2C3F4DE30')
 assert.equal(jobs[0].country,'India');assert.equal(jobs[0].city,'Bengaluru')
 assert.equal(jobs[0].sourceDetailComplete,true);assert.equal(jobs[0].sourceScopeComplete,true)
 assert.ok(jobs[0].jobDescription.length>2000)
 assert.equal(inventory.reportedTotal,6);assert.equal(inventory.indiaFacetCount,1)
 assert.equal(jobs[0].nativeFacts.membership,'native-only')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
})

test('IMTF selects explicit secondary India locations without reusing a foreign primary city',async()=>{
 const {jobs}=await replay((packet,body)=>{
  if(packet.requestedURL!==own+'A2C3F4DE30')return body
  const row=JSON.parse(body)
  row.locations.push({city:'Bengaluru',country:'India',countryCode:'IN',region:'Karnataka',hidden:false},
   {city:'Pune',country:'India',countryCode:'IN',region:'Maharashtra',hidden:false})
  return JSON.stringify(row)
 })
 assert.equal(jobs.length,1);assert.equal(jobs[0].country,'India');assert.equal(jobs[0].city,null)
 assert.equal(jobs[0].location,'Bengaluru, India / Pune, India')
 assert.equal(jobs[0].nativeFacts.country,'Morocco');assert.equal(jobs[0].nativeFacts.nativeAllLocations.length,3)
 assert.equal(readInventoryEvidence(jobs).indiaFacetCount,1)
})

test('IMTF caller limits retain full observed membership and forbid cleanup for a truncated India result',async()=>{
 const {jobs,calls}=await replay((packet,original)=>{
  const body=nativeIndia(packet,original),change=value=>value.replaceAll('Givisiez','Chennai').replaceAll('Switzerland','India').replaceAll('"countryCode":"CH"','"countryCode":"IN"')
  if(packet.requestedURL===board)return body.split('\n').map(line=>line.includes('/F92BA9812C.md')?change(line):line).join('\n')
  return packet.requestedURL.includes('F92BA9812C')?change(body):body
 },{maxJobs:1})
 assert.equal(jobs.length,1);assert.equal(jobs.nativeCollectionEvidence.observedNativeListingCount,6)
 assert.equal(jobs.nativeCollectionEvidence.sourceExplicitOutputLimit,1)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(calls.filter(row=>row.url===board).length,2)
})

test('IMTF preserves native country contradictions as incomplete instead of falsely verifying zero India',async()=>{
 await assert.rejects(replay((packet,body)=>packet.requestedURL===own+'A2C3F4DE30'?body.replaceAll('"countryCode":"MA"','"countryCode":"IN"'):body),error=>{
  assert.equal(error.code,'IMTF_NATIVE_INCOMPLETE')
  assert.equal(error.nativeEvidence.sourceScopeComplete,false)
  assert.ok(error.nativeEvidence.failures.some(row=>/country label\/code conflict/.test(row.message)))
  return true
 })
})

test('IMTF never accepts changed full closing requirements as an unchanged vacancy collection',async()=>{
 await assert.rejects(replay((packet,body,count)=>packet.requestedURL===markdown('A2C3F4DE30')&&count===2?body.replace('## Requirements','## Requirements\n\nNew required restriction.'):body),error=>{
  assert.equal(error.code,'IMTF_NATIVE_INCOMPLETE');assert.equal(error.nativeEvidence.sourceScopeComplete,false)
  assert.ok(error.nativeEvidence.failures.some(row=>/criteria conflict|criteria changed/.test(row.message)));return true
 })
})

test('IMTF rechecks missing corporate roles at closing and holds a role that reappears',async()=>{
 await assert.rejects(replay((packet,body,count)=>packet.requestedURL===stale&&count===2?{status:200,headers:{'content-type':'text/html'},body:Buffer.from('<p>Role returned</p>'),bodyComplete:true}:body),error=>{
  assert.equal(error.code,'IMTF_NATIVE_INCOMPLETE');assert.equal(error.nativeEvidence.sourceScopeComplete,false)
  assert.match(error.nativeEvidence.failures.at(-1).message,/corporate role.*(?:available|returned)|unavailable.*changed/i);return true
 })
})

test('IMTF does not treat an arbitrary missing-page response as verified stale corporate membership',async()=>{
 await assert.rejects(replay((packet,body)=>packet.requestedURL===stale?{status:404,headers:{'content-type':'text/html'},body:Buffer.from('Not found'),bodyComplete:true}:body),error=>{
  assert.equal(error.status,404);assert.equal(error.nativeEvidence.sourceScopeComplete,false);return true
 })
})

test('IMTF holds a changed final native census after closing detail reads',async()=>{
 await assert.rejects(replay((packet,body,count)=>packet.requestedURL===board&&count===2?body.replace('Business Consultant - Compliance & RegTech','Changed native title'):body),error=>{
  assert.equal(error.code,'IMTF_NATIVE_INCOMPLETE');assert.equal(error.nativeEvidence.sourceScopeComplete,false)
  assert.ok(error.nativeEvidence.failures.some(row=>/inventory changed/.test(row.message)));return true
 })
})

test('IMTF retains actual access denial policy during final verification',async()=>{
 await assert.rejects(replay((packet,body,count)=>packet.requestedURL===board&&count===2?{status:429,headers:{'content-type':'text/html'},body:Buffer.from('Rate limited'),bodyComplete:true}:body),error=>{
  assert.equal(error.status,429);assert.equal(error.failureKind,'blocked_or_access_denied');assert.equal(error.abortRetries,true);return true
 })
})
