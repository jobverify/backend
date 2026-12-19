import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-deployment-20261206.json.gz',import.meta.url))))
const feedURL=fixture.responses.find(p=>p.requestedUrl.includes('wp/v2/job_career?')).requestedUrl
async function replay(change){let changes=0;try{return await run({now:fixture.capturedAt,fetch:async(url,init)=>{assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');const p=fixture.responses.find(p=>p.requestedUrl===url);assert(p,'Genuine declared current URL only');const original=Buffer.from(p.bodyBase64,'base64').toString(),body=change?.(original,url)??original;if(body!==original)changes++;return Object.defineProperty(new Response(body,{status:p.status,headers:p.headers}),'url',{value:p.url})}})}finally{if(change)assert(changes,'mutation applied')}}
const feedEdit=(body,fn)=>{const rows=JSON.parse(body);fn(rows);return JSON.stringify(rows)}
test('all sixteen current original source response hashes are retained',()=>{assert.equal(fixture.responses.length,16);for(const p of fixture.responses){const b=Buffer.from(p.bodyBase64,'base64');assert.equal(b.length,p.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),p.sha256)}})
// Fixture closing feeds replay the captured opening bytes as regression
// controls. A separate bounded live run establishes actual closing stability.
test('current regional US profiles preserve five qualified India-office posts including the separately corroborated remote FDE',async()=>{
 const jobs=await replay();assert.deepEqual(jobs.map(j=>j.jobId),['49517','42494','47155','43841','42442']);assert(jobs.every(j=>j.country==='India'&&j.sourceDetailComplete&&j.jobDescription.length>500))
 const audit=jobs.nativeCollectionEvidence;assert.equal(audit.nativeRecords.length,8);assert.equal(audit.excludedForeignRecords.length,3)
 const remote=audit.observedRecords.find(j=>j.jobId==='43841');assert.equal(remote.country,'India');assert.equal(remote.sourceNativeCountry,null);assert.equal(remote.sourceCountryInferred,true);assert.equal(remote.nativeLocation,'Remote');assert.deepEqual(remote.nativeLocationIds,[13,14]);assert.equal(remote.sourceCountryScopeUnresolved,false)
 assert.equal(audit.sourceScopeComplete,true);assert.equal(audit.lifecycleCleanupAllowed,true);assert.equal(readInventoryEvidence(jobs).status,'complete-inventory');assert.equal(readInventoryEvidence(jobs).listingComplete,true)
})
test('unreviewed regional role SEO title remains a hard contradiction',async()=>{await assert.rejects(()=>replay((h,u)=>u.includes('/jobs/cybersecurity-sales-specialist-central-us/')?h.replaceAll('SMB &amp; Mid-Market Cybersecurity Sales Specialist','Unrelated job'):h),/title\/URL mismatch/)})
test('unrelated US regional title does not inherit the reviewed profile',async()=>{await assert.rejects(()=>replay((h,u)=>u===feedURL?feedEdit(h,rows=>{rows[0].title.rendered='Unrelated role'}):h),/title\/URL mismatch/)})
test('US taxonomy never inherits India from corporate offices',async()=>{await assert.rejects(()=>replay((h,u)=>u.includes('/wp/v2/job_location?')?h.replace('"name":"USA"','"name":"India"'):h),/Unknown or conflicting native office/)})
test('an arbitrary remote role with conflicting India taxonomy cannot acquire the reviewed FDE profile',async()=>{await assert.rejects(()=>replay((h,u)=>u===feedURL?feedEdit(h,rows=>{rows.find(r=>r.id===43841).title.rendered='Another remote role'}):h),/title\/URL mismatch|office\/taxonomy/)})
