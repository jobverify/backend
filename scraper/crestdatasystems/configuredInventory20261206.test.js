import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {BASE,CAREERS,BOARD,REBRAND,CONTACT,FEEDS} from './nativeContract.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-deployment-20261206.json.gz',import.meta.url))))
const fdeURL=BASE+'jobs/forward-deployment-engineer/'
// Retained original response entities are reused for closing regression controls.
// These controls do not claim a new live closing observation. A fresh capture
// after the shared network slot is released must establish current completion.
async function replay(edit=packet=>packet,calls=[]){
 const counts=new Map()
 const jobs=await run({now:fixture.capturedAt,fetch:async(url,init)=>{
  const original=fixture.responses.find(packet=>packet.requestedUrl===url)
  assert.ok(original,'Only an actual retained publisher declaration may be requested')
  const occurrence=(counts.get(url)??0)+1;counts.set(url,occurrence)
  calls.push({url,method:init.method,redirect:init.redirect,credentials:init.credentials})
  const row=edit({...original,body:Buffer.from(original.bodyBase64,'base64').toString(),headers:{...original.headers}},url,occurrence)
  return Object.defineProperty(new Response(row.body,{status:row.status,headers:row.headers}),'url',{value:row.url})
 }})
 return{jobs,calls}
}
const feedChange=(packet,change)=>({...packet,body:JSON.stringify(change(JSON.parse(packet.body)))})
test('current FDE Remote is a work arrangement with explicit publisher India-office associations',async()=>{
 const {jobs}=await replay(),fde=jobs.find(job=>job.jobId==='43841')
 assert.ok(fde,'Current FDE must not disappear solely because the detail says Remote')
 assert.equal(fde.country,'India');assert.equal(fde.sourceNativeCountry,null);assert.equal(fde.nativeCountry,null)
 assert.equal(fde.nativeLocation,'Remote');assert.equal(fde.workplaceType,'Remote');assert.equal(fde.location,'Remote, India')
 assert.deepEqual(fde.nativeLocationIds,[13,14]);assert.equal(fde.sourceCountryInferred,true)
 assert.equal(fde.sourceCountryProvenance.kind,'publisher-office-association')
 assert.equal(fde.sourceCountryProvenance.sourceUrl,CONTACT)
 assert.deepEqual(fde.sourceCountryProvenance.offices.map(office=>[office.id,office.heading]),[[13,'Ahmedabad, Gujarat, India'],[14,'Pune, Maharashtra, India']])
 assert.match(fde.sourceCountryProvenance.offices[0].address,/CDS House.*Ahmedabad, Gujarat 382210/)
 assert.match(fde.sourceCountryProvenance.offices[1].address,/Amar Madhuban Tech Park.*Pune, Maharashtra 411045, India/)
 assert.match(fde.jobDescription,/Comfortable working independently in a remote, customer-facing role/)
 assert.equal(fde.sourceCountryScopeUnresolved,false);assert.equal(fde.sourceDetailComplete,true)
})
test('complete configured Crest inventory is eight native roles and five India roles with final census after details and closing authority',async()=>{
 const {jobs,calls}=await replay(),audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs)
 assert.deepEqual(jobs.map(job=>job.jobId),['49517','42494','47155','43841','42442'])
 assert.equal(audit.nativeRecords.length,8);assert.equal(audit.excludedForeignRecords.length,3)
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
 assert.equal(audit.sourceScopeComplete,true);assert.equal(audit.closingInventoryAfterDetails,true)
 assert.equal(audit.closingAuthorityReconciled,true);assert.deepEqual(audit.failures,[])
 assert.equal(inventory.status,'complete-inventory');assert.equal(inventory.reportedTotal,8);assert.equal(inventory.indiaFacetCount,5)
 assert.equal(inventory.listingComplete,true);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.ok(jobs.every(job=>job.sourceListingComplete&&job.sourceScopeComplete&&job.sourceDetailComplete&&job.applicationSubmitted===false))
 assert.equal(calls.length,24)
 assert.deepEqual(calls.slice(-8).map(call=>call.url),[BASE,CAREERS,BOARD,REBRAND,CONTACT,...FEEDS])
 assert.ok(calls.every(call=>call.method==='GET'&&call.redirect==='manual'&&call.credentials==='omit'))
})
test('a native Remote-only assignment supplies no India country from unrelated employer offices',async()=>{
 const {jobs}=await replay((packet,url)=>{
  if(url===FEEDS[0])return feedChange(packet,rows=>{rows.find(row=>row.id===43841).job_location=[140];return rows})
  if(url===FEEDS[1]){const row=feedChange(packet,rows=>[...rows,{id:140,name:'Remote',slug:'remote'}]);row.headers['x-wp-total']='4';return row}
  return packet
 })
 assert.equal(jobs.length,4);assert.ok(!jobs.some(job=>job.jobId==='43841'))
 const fde=jobs.nativeCollectionEvidence.observedRecords.find(job=>job.jobId==='43841')
 assert.equal(fde.country,null);assert.equal(fde.sourceNativeCountry,null)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('mixed India and USA taxonomy cannot inherit the reviewed remote arrangement',async()=>{
 await assert.rejects(replay((packet,url)=>url===FEEDS[0]?feedChange(packet,rows=>{rows.find(row=>row.id===43841).job_location=[13,15];return rows}):packet),/country taxonomy/)
})
test('a current office heading cannot override a conflicting full employer address',async()=>{
 await assert.rejects(replay((packet,url)=>url===CONTACT?{...packet,body:packet.body.replace('CDS House, Sarkhej – Gandhinagar Hwy, nr. Sanand – Sarkhej Circle, Makarba, Ahmedabad, Gujarat 382210','20 Foreign Plaza, Toronto, Ontario, Canada')}:packet),/office.*address|address.*office/i)
})
test('role-owned country location text cannot be replaced by the reviewed Remote arrangement',async()=>{
 await assert.rejects(replay((packet,url)=>url===fdeURL?{...packet,body:packet.body.replaceAll('Remote','Remote, United States')}:packet),/detail\/feed mismatch|location|taxonomy/i)
})
for(const [name,extra] of [
 ['additional employer recruitment anchor','<a href="https://boards.greenhouse.io/crest-extra">Current jobs</a>'],
 ['neutral URL with apply label','<a href="https://www.crestdata.ai/other/">Apply now</a>'],
 ['event recruitment navigation','<button onclick="location.href=\'https://example.invalid/jobs\'">Current jobs</button>'],
 ['recruitment iframe','<iframe src="https://example.invalid/jobs"></iframe>'],
 ['srcdoc recruitment document','<iframe srcdoc="&lt;a href=&quot;https://example.invalid/jobs&quot;&gt;Current jobs&lt;/a&gt;"></iframe>'],
 ['recruitment program handoff','<script src="https://jobs.example.invalid/recruit.js"></script>'],
])test('configured inventory rejects '+name,async()=>{
 await assert.rejects(replay((packet,url)=>url===CAREERS?{...packet,body:packet.body.replace('</body>',extra+'</body>')}:packet),/handoff|navigation|recruit/i)
})
test('an inert template cannot invent a second active recruitment channel',async()=>{
 const {jobs}=await replay((packet,url)=>url===CAREERS?{...packet,body:packet.body.replace('</body>','<template><a href="https://example.invalid/jobs">Current jobs</a><iframe src="https://example.invalid/jobs"></iframe></template></body>')}:packet)
 assert.equal(jobs.length,5);assert.equal(readInventoryEvidence(jobs).listingComplete,true)
})
test('an alternate oEmbed representation cannot point at a different recruitment page',async()=>{
 await assert.rejects(replay((packet,url)=>url===CAREERS?{...packet,body:packet.body.replaceAll('url=https%3A%2F%2Fwww.crestdata.ai%2Fcareers%2F','url=https%3A%2F%2Fwww.crestdata.ai%2Fjobs%2Fother%2F')}:packet),/additional recruiting handoff/)
})
test('a job JSON alternate remains bound to its current native role ID',async()=>{
 await assert.rejects(replay((packet,url)=>url===fdeURL?{...packet,body:packet.body.replace('/wp-json/wp/v2/job_career/43841','/wp-json/wp/v2/job_career/99999')}:packet),/additional recruiting handoff/)
})
test('closing corporate navigation is revalidated before the final native census',async()=>{
 await assert.rejects(replay((packet,url,occurrence)=>url===CAREERS&&occurrence===2?{...packet,body:packet.body.replace('</body>','<a href="https://example.invalid/jobs">Current jobs</a></body>')}:packet),/handoff|navigation|recruit/i)
})
test('closing employer office country cannot drift after qualification',async()=>{
 await assert.rejects(replay((packet,url,occurrence)=>url===CONTACT&&occurrence===2?{...packet,body:packet.body.replace('Pune, Maharashtra, India','Pune, Maharashtra, Canada')}:packet),/office|address/i)
})
test('final publisher census still rejects a changed vacancy after all detail reads',async()=>{
 await assert.rejects(replay((packet,url,occurrence)=>url===FEEDS[0]&&occurrence===2?feedChange(packet,rows=>{rows[0].date='2026-12-03T05:23:03';return rows}):packet),/Final native inventory\/taxonomy drift/)
})
test('a missing native total or unseen page never qualifies complete inventory',async()=>{
 for(const headers of [{'x-wp-totalpages':'2'},{'x-wp-total':undefined}])await assert.rejects(replay((packet,url)=>{
  if(url!==FEEDS[0])return packet
  for(const [key,value] of Object.entries(headers))if(value===undefined)delete packet.headers[key];else packet.headers[key]=value
  return packet
 }),/total|page|feed/i)
})
for(const status of [403,429])test('Crest stops immediately and preserves HTTP '+status+' as an access failure',async()=>{
 const calls=[]
 await assert.rejects(replay((packet,url)=>url===FEEDS[0]?{...packet,status}:packet,calls),error=>{
  assert.equal(error.failureKind,'blocked_or_access_denied');assert.equal(error.abortRetries,true);assert.equal(error.httpStatus,status);return true
 })
 assert.equal(calls.length,6)
})
test('a successful-status challenge is stopped without returning staged jobs',async()=>{
 const calls=[]
 await assert.rejects(replay((packet,url)=>url===FEEDS[0]?{...packet,headers:{...packet.headers,'cf-mitigated':'challenge'}}:packet,calls),error=>{
  assert.equal(error.failureKind,'blocked_or_access_denied');assert.equal(error.abortRetries,true);assert.equal(error.httpStatus,200);return true
 })
 assert.equal(calls.length,6)
})
