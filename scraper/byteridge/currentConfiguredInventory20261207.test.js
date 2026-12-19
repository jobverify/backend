import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import test from 'node:test'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {LIST_URL,PROXY_URL,CAREER_PAGE_URL} from './nativeContract.js'

// Synthetic transport sequencing of retained original entities. Final live
// validation must acquire the newly required third census independently.
const programs=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-programs-20261207.json.gz',import.meta.url))))
const workplaces=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-workplaces-20261207.json.gz',import.meta.url))))
const organizations=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-organization-20261207.json.gz',import.meta.url))))
const byURL=new Map()
for(const p of programs.packets)byURL.set(p.requestedUrl,[p])
for(const p of [...workplaces.packets,...organizations.packets]){const group=byURL.get(p.requestedUrl);if(group?.[0]===p)continue;if(group&&group[0].sha256===p.sha256&&group.length===1)byURL.set(p.requestedUrl,[p]);else if(group)group.push(p);else byURL.set(p.requestedUrl,[p])}
const provider=getScraperCatalog().find(p=>p.source==='byteridge'),MAIN='https://byteridge.turbohire.co/main.e17cc3cefa750c25ca13.chunk.js'
test.beforeEach(t=>t.mock.timers.enable({apis:['Date'],now:Date.parse(workplaces.capturedAt)+1000}))
async function replay(change=()=>{},options={}){
 const calls=[],visits=new Map()
 const jobs=await createCatalogScraper(provider).run({...options,now:()=>workplaces.capturedAt,requestIntervalMs:0,fetchImpl:async(input,init)=>{
  const url=String(input),visit=(visits.get(url)??0)+1;visits.set(url,visit);calls.push({url,method:init.method,body:init.body??null})
  let packet
  if(url.endsWith('/api/token/noauth'))packet={body:Buffer.from(JSON.stringify({access_token:'synthetic-hermetic-anonymous-public-session',token_type:'Bearer',expires_in:3600,ShouldRedirect:false})),status:200,headers:{'content-type':'application/json'},url}
  else{
   const group=byURL.get(url);assert.ok(group,'Only original declared corporate/native acquisitions: '+url)
   const p=group[Math.min(visit-1,group.length-1)];packet={body:Buffer.from(p.bodyBase64,'base64'),status:p.status,headers:p.headers,url:p.responseUrl??p.url}
  }
  change(packet,url,visit)
  return Object.defineProperty(new Response(packet.body,{status:packet.status,headers:packet.headers}),'url',{value:packet.url})
 }})
 return{jobs,calls,visits,audit:jobs[0]?.nativeCollectionEvidence,evidence:readInventoryEvidence(jobs),assessment:assessSoftFailureAcquisition(provider,jobs)}
}
test('Current Byteridge complete advertised inventory requires all four current roles, closing program measurements and a final paired census',async()=>{
 const r=await replay();assert.equal(r.jobs.length,4,JSON.stringify(r.audit.reasons));assert.equal(r.calls.length,58)
 assert.equal(r.evidence.listingComplete,true);assert.equal(r.evidence.reportedTotal,4);assert.equal(r.evidence.indiaFacetCount,4)
 assert.equal(r.assessment.runnerOutcome.success,true)
 assert.equal(r.audit.configuredPublicInventoryComplete,true);assert.equal(r.audit.finalCensusAfterClosingDetails,true);assert.equal(r.audit.closingProgramsReconciled,true)
 assert.equal(r.visits.get(MAIN),2);assert.equal(r.visits.get(LIST_URL),3);assert.equal(r.visits.get(PROXY_URL),3)
 assert.equal(r.audit.sourceScopeComplete,false);assert.equal(r.audit.lifecycleCleanupAllowed,false);assert.equal(sourceLifecycleCleanupForbidden(r.jobs),true)
 assert.ok(r.jobs.every(j=>j.country==='India'&&j.sourceDetailComplete&&j.nativeRoleClosingReconciled&&j.sourceListingComplete))
})
test('Current Byteridge final native changes after closing details prevent a complete advertised inventory',async()=>{
 const r=await replay((p,url,visit)=>{if(url===LIST_URL&&visit===3){const v=JSON.parse(p.body);v.Result[0].JobTitle+=' changed after detail reads';p.body=JSON.stringify(v)}})
 assert.equal(r.evidence.listingComplete,false);assert.equal(r.audit.configuredPublicInventoryComplete,false)
 assert.ok(r.audit.reasons.includes('final-configured-native-inventory-changed'))
})
test('Current Byteridge final corporate membership changes cannot borrow a stable native count',async()=>{
 const r=await replay((p,url,visit)=>{if(url===PROXY_URL&&visit===3){const v=JSON.parse(p.body);v.Result.pop();v.Total--;p.body=JSON.stringify(v)}})
 assert.equal(r.evidence.listingComplete,false);assert.ok(r.audit.reasons.includes('final-configured-corporate-inventory-changed'))
})
test('Current Byteridge a changed closing program cannot borrow its opening hash',async()=>{
 await assert.rejects(replay((p,url,visit)=>{if(url===MAIN&&visit===2)p.body=Buffer.concat([p.body,Buffer.from('\nwindow.changedClosingProgram=true')])}),/closing current native client bytes changed/)
})
test('Current Byteridge a caller cap cannot qualify a complete published inventory',async()=>{
 const r=await replay(undefined,{maxJobs:1});assert.equal(r.jobs.length,1);assert.equal(r.evidence.listingComplete,false)
 assert.ok(r.audit.reasons.includes('caller-cap-after-full-native-reconciliation'))
})
test('Current Byteridge opaque caller cancellation during final census preserves the reason',async()=>{
 const controller=new AbortController(),reason=Object.freeze({callerCancelled:'after closing details'})
 await assert.rejects(replay((_p,url,visit)=>{if(url===PROXY_URL&&visit===3)controller.abort(reason)},{signal:controller.signal}),error=>error===reason)
})
for(const status of [403,429])test('Current Byteridge HTTP '+status+' stops before any alternate or repeated read',async()=>{
 let reads=0
 await assert.rejects(replay((p,url)=>{reads++;assert.equal(url,CAREER_PAGE_URL);p.status=status;p.body='Unavailable'}),error=>error.status===status)
 assert.equal(reads,1)
})
