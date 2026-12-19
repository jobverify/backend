import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
const api=await import('./currentCompleteInventory20261206.js').catch(e=>e.code==='ERR_MODULE_NOT_FOUND'?{}:Promise.reject(e))
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-complete-20261206.json.gz',import.meta.url))))

async function replay(t,change,options={},entry=api.runCurrentCompleteInventory){
 assert.equal(typeof entry,'function','The complete collector must acquire and reconcile the declared backend queries')
 t.mock.timers.enable({apis:['Date'],now:Date.parse(fixture.sourceNow)+1000})
 t.mock.method(globalThis,'fetch',async()=>{throw Error('Real network forbidden')})
 const calls=[];let mutations=0
 const fetchImpl=async(url,options={})=>{
  const packet=structuredClone(fixture.packets[calls.length]);assert(packet,'Only captured declared reads are available')
  assert.equal(String(url),packet.requestedUrl);assert.equal(options.method??'GET',packet.request.method)
  assert.equal(options.redirect,'manual');assert.equal(options.credentials,'omit')
  assert.equal(options.body??null,packet.request.body??null)
  calls.push({url:String(url),method:options.method??'GET'})
  let body=Buffer.from(packet.bodyBase64,'base64')
  const initialStatus=packet.status,edited=change?.(packet,body.toString('utf8'),calls.length-1)
  if(edited!==undefined||packet.status!==initialStatus)mutations++
  if(edited!==undefined)body=Buffer.from(edited)
  return Object.defineProperty(new Response(body,{status:packet.status,headers:packet.headers}),'url',{value:packet.url})
 }
 let jobs
 try{jobs=await entry({fetchImpl,requestIntervalMs:0,now:()=>fixture.sourceNow,...options})}
 catch(error){if(change)assert(mutations>0,'The intended response mutation was reached');throw error}
 if(change)assert(mutations>0,'The intended response mutation was reached')
 return {jobs,calls,audit:jobs.nativeCollectionEvidence,evidence:readInventoryEvidence(jobs),assessment:assessSoftFailureAcquisition({source:'datafold',companyName:'Datafold'},jobs)}
}

test('Current complete source reconciles every declared board and compensation query with both full public roles',async t=>{
 const result=await replay(t)
 assert.equal(result.calls.length,18);assert.equal(result.calls.filter(r=>r.method==='POST').length,6)
 assert.equal(result.jobs.length,0);assert.equal(result.audit.observedListingCount,2)
 assert.equal(result.audit.observedIndiaListingCount,0);assert.equal(result.audit.ownGraphQLBackendResponseAcquired,true)
 assert.equal(result.audit.sourceScopeComplete,true);assert.equal(result.audit.sourceDeclaredBoardScopeComplete,true)
 assert.equal(result.audit.sourceCompanyWideScopeComplete,false);assert.equal(result.audit.finalInventoryReadAfterDetails,true)
 assert.equal(sourceLifecycleCleanupForbidden(result.jobs),false)
 assert.equal(result.evidence.status,'verified-empty');assert.equal(result.evidence.indiaFacetCount,0)
 assert.equal(result.assessment.zeroJobEvidence,'verified-empty');assert.equal(result.assessment.runnerOutcome.success,true)
 assert.notEqual(result.assessment.runnerOutcome.partial,true)
 assert.notEqual(result.assessment.cleanupOptions.replaceExisting,false)
})

test('Every complete-source fixture packet retains genuine captured response bytes',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.packets.length,18)
 for(const packet of fixture.packets){const body=Buffer.from(packet.bodyBase64,'base64');assert.equal(body.length,packet.bytes);assert.equal(createHash('sha256').update(body).digest('hex'),packet.sha256);assert.equal(packet.status,200)}
})

test('Registered Datafold source acquires the actual declared backend before qualifying complete inventory',async t=>{
 const provider=getScraperCatalog().find(row=>row.source==='datafold')
 const result=await replay(t,null,{},options=>createCatalogScraper(provider).run(options))
 assert.equal(result.calls.length,18)
 assert.equal(result.audit.ownGraphQLBackendResponseAcquired,true)
 assert.equal(result.audit.sourceScopeComplete,true)
 assert.notEqual(provider.sourceScopeComplete,false);assert.notEqual(provider.lifecycleCleanupAllowed,false)
 assert.equal(assessSoftFailureAcquisition(provider,result.jobs).zeroJobEvidence,'verified-empty')
})

const mutateJSON=(index,edit)=>(packet,text,at)=>{if(at===index){const data=JSON.parse(text);edit(data);return JSON.stringify(data)}}
for(const[name,index,edit]of[
 ['declared board role missing',10,d=>d.data.jobBoardWithTeams.jobPostings.pop()],
 ['declared board role duplicated',10,d=>d.data.jobBoardWithTeams.jobPostings.push(d.data.jobBoardWithTeams.jobPostings[0])],
 ['declared country changed',10,d=>d.data.jobBoardWithTeams.jobPostings[0].locationName='India'],
 ['declared team replaced',10,d=>d.data.jobBoardWithTeams.teams[0].name='Other Team'],
 ['GraphQL errors',10,d=>d.errors=[{message:'Partial response'}]],
 ['compensation detail changed',12,d=>d.data.jobPosting.compensationTiers[0].tierSummary+=' India eligible'],
 ['closing query inventory changed',13,d=>d.data.jobBoardWithTeams.jobPostings[0].title='Changed role'],
 ['closing compensation changed',15,d=>d.data.jobPosting.compensationTiers=[]],
 ['final native inventory changed',17,d=>d.jobs.pop()],
])test('Complete source cannot certify India zero when '+name,async t=>assert.rejects(replay(t,mutateJSON(index,edit)),error=>error.nativeContradiction===true))

for(const status of[403,429])test('Declared query HTTP '+status+' stops without retry or zero certification',async t=>{
 let denied=0
 await assert.rejects(replay(t,(packet,_text,index)=>{if(index===10){packet.status=status;denied++;return 'Unavailable'}}))
 assert.equal(denied,1)
})

test('Caller zero cap remains incomplete and makes no requests',async t=>{
 const result=await replay(t,null,{maxJobs:0})
 assert.equal(result.calls.length,0);assert.equal(result.evidence.status,'coverage-gap')
 assert.notEqual(result.assessment.runnerOutcome.success,true)
})

test('Opaque caller cancellation survives the final audit callback',async t=>{
 const controller=new AbortController(),reason={cancelled:'caller'}
 await assert.rejects(replay(t,null,{signal:controller.signal,onAudit(){controller.abort(reason)}}),error=>error===reason)
})
