import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
globalThis.fetch=async()=>{throw Error('Iron Mountain whole-clause checks have no network')}
const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js'),{assessSoftFailureAcquisition}=await import('../../scripts/softFailureAssessment20261113.mjs'),provider=getScraperCatalog().find(p=>p.source==='ironmountainindia'),fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url)))),packets=new Map(fixture.responses.map(p=>[p.url,p])),detailURL=fixture.responses[13].url,target='5A1F396977E146999645E805A0AEDFE2',sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
async function acquire(paragraph){let calls=0;const altered=[];const jobs=await createCatalogScraper(provider).run({requestIntervalMs:0,now:()=> '2026-12-19T08:35:00.000Z',fetchImpl:async(url,init)=>{calls++;assert.equal(init.method,'GET');assert.equal(init.credentials,'omit');const p=packets.get(url);assert.ok(p);let b=Buffer.from(p.bodyBase64,'base64');if(url===detailURL&&paragraph){const dto=JSON.parse(b);dto.html_description+='<p>'+paragraph+'</p>';b=Buffer.from(JSON.stringify(dto));altered.push({dto,bodyBase64:b.toString('base64')})}return Object.defineProperties(new Response(b,{status:p.status,headers:p.headers}),{url:{value:p.finalURL},redirected:{value:p.redirected}})}});return{jobs,assessment:assessSoftFailureAcquisition(provider,jobs),altered,calls}}
let genuine
test('closure-set genuine control remains six native/four eligible',async()=>{genuine=await acquire(null);assert.equal(genuine.jobs.length,6);assert.equal(genuine.assessment.eligibleJobs,4);assert.equal(genuine.calls,48)})
const cases=[
 [5,"This role is closed unless applicants reside in India and must hold a UK residence permit."],
 [6,"This role is closed unless applicants reside in India to apply."],
 [5,"This role is closed unless applicants reside in India to apply from UK."],
 [5,"This role is closed unless applicants."],
 [5,"This role is closed except applicants."],
 [
  5,
  "This role is closed unless applicants reside in the United Kingdom."
 ],
 [
  5,
  "This role is closed unless applicants reside in the United Kingdom or Canada."
 ],
 [
  5,
  "This role is closed to applicants residing in India or outside India."
 ],
 [
  5,
  "This role is closed to applicants residing outside India or in India."
 ],
 [
  6,
  "This role is closed unless applicants reside in India."
 ],
 [
  6,
  "This role is closed unless applicants reside in the United Kingdom or India."
 ],
 [
  6,
  "This role is closed unless applicants reside in India or the United Kingdom."
 ],
 [
  6,
  "This role is closed unless applicants reside in UK, India or Canada."
 ],
 [
  6,
  "This role is closed unless applicants reside in India (Mumbai) or UK (London)."
 ],
 [
  5,
  "This role is closed unless applicants reside outside India."
 ],
 [
  6,
  "This role is closed unless applicants reside outside UK."
 ],
 [
  5,
  "This role is closed unless applicants do not reside in India."
 ],
 [
  6,
  "This role is closed unless applicants do not reside in UK."
 ],
 [
  5,
  "This role is closed unless applicants reside in Atlantis."
 ],
 [
  5,
  "This role is closed unless applicants have experience in India."
 ],
 [
  5,
  "This role is closed unless applicants meet the qualifications."
 ],
 [
  5,
  "This role is closed unless applicants reside in UK or Canada. Our customers are in India."
 ],
 [
  5,
  "This role is closed unless applicants reside in India but India applicants are excluded."
 ],
 [
  5,
  "This role is closed except to applicants residing in UK or Canada."
 ],
 [
  6,
  "This role is closed except to applicants residing in UK or India."
 ],
 [
  6,
  "This role is closed except to residents of India or UK."
 ],
 [
  5,
  "This role is closed except to residents of Atlantis."
 ],
 [
  5,
  "This role is closed except for applicants residing outside India."
 ],
 [
  6,
  "This role is closed except for applicants residing outside UK."
 ],
 [
  5,
  "This role is closed to applicants residing in India and outside India."
 ],
 [
  5,
  "This role is closed to applicants residing outside India and in India."
 ],
 [
  5,
  "This role is closed to applicants residing in India, outside India."
 ],
 [
  5,
  "This role is closed to applicants residing outside India / in India."
 ],
 [
  5,
  "This role is closed to applicants residing in India &amp; outside India."
 ],
 [
  5,
  "This role is closed to applicants residing in UK or India."
 ],
 [
  5,
  "This role is closed to applicants residing in India or UK."
 ],
 [
  6,
  "This role is closed to applicants residing in Canada or outside India."
 ],
 [
  6,
  "This role is closed to applicants residing outside India or in Canada."
 ],
 [
  6,
  "This role is closed to applicants residing outside India or Canada."
 ],
 [
  6,
  "This role is closed to applicants not residing in India."
 ],
 [
  5,
  "This role is closed to applicants not residing in UK."
 ],
 [
  5,
  "This role is closed to applicants residing outside India or outside UK."
 ],
 [
  6,
  "This role is closed to applicants residing outside India and Canada."
 ],
 [
  5,
  "This role is closed to applicants residing in Atlantis."
 ],
 [
  5,
  "This role is closed to applicants pending approval."
 ],
 [
  6,
  "This role is closed to applicants who do not meet the qualifications."
 ],
 [
  5,
  "This role is closed under an unreviewed condition."
 ],
 [
  6,
  "This role is closed to all applicants unless they reside in India."
 ],
 [
  5,
  "This role is closed to all applicants unless they reside in UK or Canada."
 ],
 [
  6,
  "This role is closed to all applicants except applicants residing in India or Canada."
 ],
 [
  5,
  "This role is closed to all applicants except applicants residing in UK or Canada."
 ],
 [
  6,
  "This role is not closed."
 ],
 [
  5,
  "This role is closed."
 ],
 [
  6,
  "Applications for other roles are closed. This role remains open to applicants in India."
 ],
 [
  6,
  "Applications for this role are closed to applicants residing outside India."
 ],
 [
  5,
  "Applications for this role are closed unless applicants reside in UK."
 ],
 [
  6,
  "We are no longer accepting applications except from applicants residing in India."
 ],
 [
  5,
  "We are no longer accepting applications unless applicants reside in UK."
 ],
 [
  6,
  "This role is closed unless candidates currently live in India or Canada."
 ],
 [
  5,
  "This role is closed unless candidates currently live in U.S. or Canada."
 ],
 [
  6,
  "This role is closed to residents of Japan or Canada."
 ],
 [
  5,
  "This role is closed to residents of Japan or India."
 ],
 [
  5,
  "This role is closed unless applicants reside in Japan Nagar."
 ],
 [
  6,
  "This role is closed unless applicants reside in Japan Nagar, India."
 ]
]
for(const[expected,paragraph]of cases)test('closure set '+expected+' native: '+paragraph,async()=>{
 const r=await acquire(paragraph);assert.equal(r.jobs.length,expected);assert.equal(r.assessment.eligibleJobs,expected===6?4:3);assert.equal(r.calls,48);assert.equal(r.jobs.some(j=>j.jobId===target),expected===6);assert.deepEqual(r.jobs.filter(j=>j.jobId!==target).map(j=>j.jobId),genuine.jobs.filter(j=>j.jobId!==target).map(j=>j.jobId));for(const j of r.jobs.filter(j=>j.jobId!==target))assert.equal(sha(j),sha(genuine.jobs.find(x=>x.jobId===j.jobId)))
 const audit=r.jobs.nativeCollectionEvidence,observation=audit.observations.find(o=>o.id===target);assert.equal(audit.observations.length,14);assert.equal(observation.qualified,expected===6);assert.equal(r.altered.length,2);assert.equal(sha(observation.sourceNativeListingRecord),sha(genuine.jobs.find(j=>j.jobId===target).sourceNativeListingRecord));assert.equal(sha(observation.sourceNativeDetail),sha(r.altered[0].dto));for(const[phase,i]of[['opening',0],['closing',1]])assert.equal(sha(audit[phase].details.find(d=>d.guid===target).nativeDetail),sha(r.altered[i].dto));const raw=audit.rawPages.filter(p=>p.url===detailURL);assert.equal(raw.length,2);raw.forEach((p,i)=>assert.equal(p.bodyBase64,r.altered[i].bodyBase64));assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(r.assessment.cleanupOptions.replaceExisting,false)
})
