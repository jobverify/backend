import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {makeJob,CAREERS} from './nativeModels.js'
import {runUnosecurNative} from './nativeCareers.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-client-20261128.json.gz',import.meta.url))))
const expected=fixture.registeredCapture.expectedJobsExceptDuplicatedCollectionAudit
const india=expected.find(job=>job.country==='India')
const places=record=>[record.role.jobPosting.jobLocation].flat()
const applicants=record=>[record.role.jobPosting.applicantLocationRequirements].flat()
const qualify=record=>makeJob(JSON.stringify(record.api),record.listing,record.role,record.careers,record.client,india.scrapedAt)

for(const [label,change]of [
 ['API work-country override',record=>{record.api.data.requisition.locations[0].work_country='Germany'}],
 ['API unknown geography',record=>{record.api.data.requisition.locations[0].geography={country:'Germany'}}],
 ['schema Place country override',record=>{places(record)[0].addressCountry='Germany'}],
 ['schema Place extra address',record=>{places(record)[0].containedInPlace={address:{addressCountry:'Germany'}}}],
 ['schema address region override',record=>{places(record)[0].address.addressRegion='Berlin, Germany'}],
 ['schema address country-code override',record=>{places(record)[0].address.country_code='DE'}],
 ['known street address contradiction',record=>{places(record)[0].address.streetAddress='Berlin, Germany'}],
 ['applicant country-code override',record=>{applicants(record)[0].country_code='DE'}],
 ['applicant address alternative',record=>{applicants(record)[0].address={addressCountry:'Germany'}}],
 ['schema Place type drift',record=>{places(record)[0]['@type']='VirtualLocation'}],
 ['schema address type drift',record=>{places(record)[0].address['@type']='Country'}],
 ['applicant type drift',record=>{applicants(record)[0]['@type']='Organization'}],
])test('nested native '+label+' holds country while preserving the complete role',()=>{
 const record=structuredClone(india.nativeSourceRecord);change(record)
 const job=qualify(record)
 assert.equal(job.country,null);assert.equal(job.city,null);assert.equal(job.location,null)
 assert.equal(job.sourceCountryScopeUnresolved,true)
 assert.equal(job.sourceDetailComplete,false);assert.equal(job.lifecycleCleanupAllowed,false)
 assert.deepEqual(job.nativeSourceRecord,record)
 assert.equal(Object.hasOwn(job,'sourceWorksiteCountryProof'),false)
})

test('unchanged explicit native geography remains qualified from both independent country declarations',()=>{
 const job=qualify(structuredClone(india.nativeSourceRecord))
 assert.equal(job.country,'India');assert.equal(job.city,'Bengaluru')
 assert.equal(job.sourceDetailComplete,false);assert.equal(job.lifecycleCleanupAllowed,false)
})

async function replay({onAudit,signal,transform=packet=>packet}={}){
 let at=0
 const fetchImpl=async(url,options)=>{
  const packet=structuredClone(fixture.registeredCapture.packets[at])
  assert.ok(packet,'unexpected request after the complete native graph')
  assert.equal(url,packet.requestedUrl);assert.equal(options.method,'GET')
  const changed=transform(packet,at++)
  const response=new Response(changed.body,{status:changed.status,headers:changed.headers})
  Object.defineProperty(response,'url',{value:changed.url});return response
 }
 return {jobs:await runUnosecurNative({fetchImpl,minIntervalMs:0,now:india.scrapedAt,onAudit,signal}),requests:at}
}

test('audit observers cannot mutate returned counts, raw evidence or authority holds',async()=>{
 const {jobs,requests}=await replay({onAudit:audit=>{
  audit.sourceScopeComplete=true;audit.lifecycleCleanupAllowed=true;audit.nativeRecords=0
  audit.openingCareers.nativeRecord.rows.length=0;audit.responses.length=0
 }})
 assert.equal(requests,40);assert.equal(jobs.length,9)
 const audit=jobs[Symbol.for('jobverify.verified-recruitment-observations')]
 assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.lifecycleCleanupAllowed,false)
 assert.equal(audit.nativeRecords,9);assert.equal(audit.openingCareers.nativeRecord.rows.length,9)
 assert.equal(audit.responses.length,40)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})

test('a stable extra native location field remains unknown across both complete collection phases',async()=>{
 const {jobs,requests}=await replay({transform:packet=>{
  if(packet.requestedUrl===india.sourceWorksiteCountryProof.apiURL){
   const data=JSON.parse(packet.body);data.data.requisition.locations[0].work_country='Germany';packet.body=JSON.stringify(data)
  }
  return packet
 }})
 assert.equal(requests,40);assert.equal(jobs.length,9)
 assert.equal(jobs.filter(job=>job.country==='India').length,3)
 const held=jobs.find(job=>job.jobId===india.jobId)
 assert.equal(held.country,null);assert.equal(held.nativeRoleClosingReconciled,true)
 assert.equal(held.nativeSourceRecord.api.data.requisition.locations[0].work_country,'Germany')
 assert.deepEqual(held.nativeSourceRecord,held.nativeClosingRecord)
 assert.equal(held.sourceDetailComplete,false);assert.equal(held.lifecycleCleanupAllowed,false)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})

test('closing nested geography drift holds the affected role and retains both raw models',async()=>{
 const {jobs,requests}=await replay({transform:(packet,index)=>{
  if(index>20&&packet.requestedUrl===india.sourceWorksiteCountryProof.apiURL){
   const data=JSON.parse(packet.body);data.data.requisition.locations[0].work_country='Germany';packet.body=JSON.stringify(data)
  }
  return packet
 }})
 assert.equal(requests,40);assert.equal(jobs.length,8)
 assert.equal(jobs.some(job=>job.jobId===india.jobId),false)
 const held=jobs[0].sourceNativeCollectionAudit.heldNativeRows
 assert.equal(held.length,1);assert.equal(held[0].jobId,india.jobId)
 assert.equal(Object.hasOwn(JSON.parse(held[0].opening.rawAPIJSON).data.requisition.locations[0],'work_country'),false)
 assert.equal(JSON.parse(held[0].closing.rawAPIJSON).data.requisition.locations[0].work_country,'Germany')
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})

for(const reason of [null,Object.freeze({opaque:'caller'})])test('audit observer cancellation preserves the exact opaque caller reason '+(reason===null?'null':'object'),async()=>{
 const controller=new AbortController()
 await assert.rejects(replay({signal:controller.signal,onAudit:()=>{
  controller.abort(reason);return new Promise(()=>{})
 }}),error=>error===reason)
})

test('pre-aborted opaque null caller performs no native read and preserves null',async()=>{
 const controller=new AbortController();controller.abort(null);let calls=0
 await assert.rejects(runUnosecurNative({signal:controller.signal,fetchImpl:async()=>{calls++;throw Error('unexpected '+CAREERS)},minIntervalMs:0}),error=>error===null)
 assert.equal(calls,0)
})
