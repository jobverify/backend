import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/deployment-20261206/responses.json.gz',import.meta.url))))
const board='https://signzy.keka.com/careers/api/jobs/default/active',embed='https://signzy.keka.com/careers/api/embedjobs/default/active/54e30b3d-e138-4862-8055-8b2ce8c31009'
const both=url=>[board,embed].includes(url)
function harness(mutate=()=>{}){const requests=[],counts=new Map();return{requests,fetchImpl:async(url,init)=>{assert.ok(!init.body);const packet=fixture.responses[url];assert.ok(packet,'unrecorded request '+url);const seen=(counts.get(url)||0)+1;counts.set(url,seen);const state={url,body:packet.body,status:packet.status,seen,requests};mutate(state);requests.push(url);return{status:state.status,url:state.url,text:async()=>state.body}}}}
test('current Signzy fixture recovers thirteen complete native India roles and holds only the genuinely missing workplace',async()=>{
 let audit;const h=harness(),jobs=await run({...h,onAudit:value=>audit=value})
 assert.equal(jobs.length,13);assert.ok(jobs.every(job=>job.sourceDetailComplete===true&&job.country==='India'))
 assert.deepEqual(audit.unresolvedCountryRoleIds,['133484']);assert.deepEqual(audit.scopeReasons,[])
 assert.equal(audit.finalCensusAfterClosingDetails,true);assert.equal(audit.sourceScopeComplete,false)
 assert.equal(readInventoryEvidence(jobs).reportedTotal,14);assert.equal(readInventoryEvidence(jobs).indiaFacetCount,null)
 const sales=jobs.find(job=>job.jobId==='146406');assert.deepEqual(sales.locations,['Bangalore, India','Chennai, India']);assert.deepEqual(sales.sourceNativePayload.jobLocations,[])
 for(const id of ['148030','146406','137219']){const job=jobs.find(job=>job.jobId===id);assert.equal(job.sourceNativeCountry,null);assert.equal(job.sourceCountryInferredFromCity,true)}
 assert.equal(jobs.find(job=>job.jobId==='148029').sourceNativeCountry,'India')
 assert.equal(jobs.find(job=>job.jobId==='148029').postingDate,'2026-11-22T20:27:20.000Z')
 assert.ok(!jobs.some(job=>job.jobId==='133484'))
 assert.equal(jobs.nativeCollectionEvidence,audit)
})
test('a changed reviewed city-only description cannot reuse its country proof',async()=>{
 const h=harness(state=>{if(both(state.url)){const rows=JSON.parse(state.body);const row=rows.find(row=>row.id===148030);assert.ok(row.description.includes('Bengaluru'));row.description=row.description.replaceAll('Bengaluru','Remote');state.body=JSON.stringify(rows)}else if(state.url.endsWith('/jobdetails/148030'))state.body=state.body.replaceAll('Bengaluru','Remote')})
 const jobs=await run(h);assert.equal(jobs.length,12);assert.ok(!jobs.some(job=>job.jobId==='148030'));assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
test('native India department and INR salary cannot qualify the locationless Jr Hunter role',async()=>{
 const jobs=await run(harness());assert.ok(!jobs.some(job=>job.jobId==='133484'))
 const held=jobs.nativeCollectionEvidence.unresolvedNativeRoles.find(row=>String(row.id)==='133484')
 assert.equal(held.payload.departmentName,'Sales (India) - North POD');assert.equal(held.payload.salaryRange.currency,'INR');assert.deepEqual(held.payload.jobLocations,[])
})
test('the final full native census follows closing own details and rejects a changed last response',async()=>{
 let checked=false;const h=harness(state=>{if(state.url===board&&state.seen===3){assert.equal(state.requests.filter(url=>url.includes('/jobdetails/')).length,28);const rows=JSON.parse(state.body);rows.pop();state.body=JSON.stringify(rows);checked=true}})
 await assert.rejects(run(h),/final.*census/);assert.equal(checked,true)
})
test('changed native renderer cannot borrow a reviewed complete-array contract',async()=>{
 const h=harness(state=>{if(state.url.includes('/api/embedjobs/js/'))state.body+='\nwindow.changed=true;'})
 await assert.rejects(run(h),/native renderer/)
})
