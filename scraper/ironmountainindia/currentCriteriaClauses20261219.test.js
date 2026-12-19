import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
globalThis.fetch=async()=>{throw Error('Iron Mountain whole-clause checks have no network')}
const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js'),{assessSoftFailureAcquisition}=await import('../../scripts/softFailureAssessment20261113.mjs'),provider=getScraperCatalog().find(p=>p.source==='ironmountainindia'),fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url)))),packets=new Map(fixture.responses.map(p=>[p.url,p])),detailURL=fixture.responses[13].url,target='5A1F396977E146999645E805A0AEDFE2',sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
async function acquire(paragraph){let calls=0;const altered=[];const jobs=await createCatalogScraper(provider).run({requestIntervalMs:0,now:()=> '2026-12-19T08:35:00.000Z',fetchImpl:async(url,init)=>{calls++;assert.equal(init.method,'GET');assert.equal(init.credentials,'omit');const p=packets.get(url);assert.ok(p);let b=Buffer.from(p.bodyBase64,'base64');if(url===detailURL&&paragraph){const dto=JSON.parse(b);dto.html_description+='<p>'+paragraph+'</p>';b=Buffer.from(JSON.stringify(dto));altered.push({dto,bodyBase64:b.toString('base64')})}return Object.defineProperties(new Response(b,{status:p.status,headers:p.headers}),{url:{value:p.finalURL},redirected:{value:p.redirected}})}});return{jobs,assessment:assessSoftFailureAcquisition(provider,jobs),altered,calls}}
let genuine
test('whole-clause genuine control remains six native/four eligible',async()=>{genuine=await acquire(null);assert.equal(genuine.jobs.length,6);assert.equal(genuine.assessment.eligibleJobs,4);assert.equal(genuine.calls,48)})
const cases=[
 [5,'This position is based exclusively in US.'],
 [5,'This position is based only in the United Kingdom (London).'],
 [5,'Candidates must currently reside in the United Kingdom or Canada.'],
 [6,'This position is based only in the United Kingdom and India.'],
 [6,'Candidates must currently reside in the United Kingdom, India or Canada.'],
 [6,'This role is closed to applicants outside India.'],
 [5,'This position is based only in U.S. (Texas).'],
 [5,'This position is based exclusively in ＵＳ.'],
 [5,'Candidates must currently reside in U.K. (London) or Canada.'],
 [5,'Candidates must currently reside in UK / Canada.'],
 [5,'Candidates must currently reside in UK &amp; Canada.'],
 [5,'Candidates must currently reside in UK, Canada or Japan.'],
 [5,'Candidates must currently reside in UK and Canada.'],
 [5,'Candidates must currently reside in UK and support customers in India.'],
 [5,'Candidates must currently reside in UK or Canada. We also have offices in India.'],
 [5,'Candidates must currently reside in UK or Canada; our customers are in India.'],
 [5,'Candidates must currently reside in Atlantis.'],
 [5,'Candidates must currently reside in the United Kingdom, excluding India.'],
 [6,'Candidates must currently reside in India or the United Kingdom.'],
 [6,'Candidates must currently reside in India (Mumbai) or UK (London).'],
 [6,'Candidates must currently reside in UK (London) or India (Chennai).'],
 [6,'Candidates must currently reside in UK / India.'],
 [6,'Candidates must currently reside in UK &amp; India.'],
 [6,'Candidates must currently reside in UK, Canada and India.'],
 [6,'Candidates must currently reside in India or Canada to apply.'],
 [6,'Candidates must have experience supporting customers in the United Kingdom.'],
 [6,'Candidates must currently reside in Japan Nagar, India.'],
 [6,'Candidates must currently reside in UK Nagar, India.'],
 [6,'Applications for this role are closed to candidates outside India.'],
 [6,'This role is closed to applicants who do not meet the qualifications.'],
 [5,'This role is closed to applicants residing in UK and India.'],
 [5,'This role is closed to applicants residing in UK, India or Canada.'],
 [6,'This role is closed to applicants residing in UK or Canada.'],
 [6,'This role is closed to applicants not residing in India.'],
 [6,'This role is closed except to residents of UK or India.'],
 [5,'This role is closed to applicants residing in India.'],
 [5,'Applications for this role are closed to all applicants.'],
 [6,'This role is closed except to residents of India.'],
 [5,'This role is closed except to residents of the United Kingdom.'],
 [6,'We are no longer accepting applications from candidates outside India.'],
 [5,'We are no longer accepting applications from candidates in India.'],
 [5,'This position is based only in the United Kingdom.'],
 [5,'This role is closed.'],
 [6,'Applications for other roles are closed. This role remains open to applicants in India.'],
]
for(const[expected,paragraph]of cases)test('complete clause '+expected+' native: '+paragraph,async()=>{
 const r=await acquire(paragraph);assert.equal(r.jobs.length,expected);assert.equal(r.assessment.eligibleJobs,expected===6?4:3);assert.equal(r.calls,48);assert.equal(r.jobs.some(j=>j.jobId===target),expected===6);assert.deepEqual(r.jobs.filter(j=>j.jobId!==target).map(j=>j.jobId),genuine.jobs.filter(j=>j.jobId!==target).map(j=>j.jobId));for(const j of r.jobs.filter(j=>j.jobId!==target))assert.equal(sha(j),sha(genuine.jobs.find(x=>x.jobId===j.jobId)))
 const audit=r.jobs.nativeCollectionEvidence,observation=audit.observations.find(o=>o.id===target);assert.equal(audit.observations.length,14);assert.equal(observation.qualified,expected===6);assert.equal(r.altered.length,2);assert.equal(sha(observation.sourceNativeListingRecord),sha(genuine.jobs.find(j=>j.jobId===target).sourceNativeListingRecord));assert.equal(sha(observation.sourceNativeDetail),sha(r.altered[0].dto));for(const[phase,i]of[['opening',0],['closing',1]])assert.equal(sha(audit[phase].details.find(d=>d.guid===target).nativeDetail),sha(r.altered[i].dto));const raw=audit.rawPages.filter(p=>p.url===detailURL);assert.equal(raw.length,2);raw.forEach((p,i)=>assert.equal(p.bodyBase64,r.altered[i].bodyBase64));assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(r.assessment.cleanupOptions.replaceExisting,false)
})
