import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import test from 'node:test'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {OFFICIAL_CAREERS_URL,FILTERED_JOBS_URL,API_BASE_URL} from './script.js'
const initial=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-deployment-20261207.json.gz',import.meta.url))))
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-completion-20261207.json.gz',import.meta.url))))
const byURL=new Map(initial.packets.map(p=>[p.requestedUrl,[p]]))
for(const p of fixture.packets){const group=byURL.get(p.requestedUrl);if(group)group.push(p);else byURL.set(p.requestedUrl,[p])}
const provider=getScraperCatalog().find(p=>p.source==='britannia'),offered='29ac46eb-5505-4992-b608-5e2c9c8db95e',doc=fixture.document,detailURL=API_BASE_URL+'/api/publicjobs/'+offered+'?fieldVisibility=CareerPage'
const roleProgram=fixture.packets.find(p=>p.requestedUrl.includes('/62.')).requestedUrl
async function replay(change=()=>{},options={}){
 const calls=[],visits=new Map()
 const jobs=await createCatalogScraper(provider).run({now:()=>fixture.capturedAt,requestIntervalMs:0,...options,fetchImpl:async(input,init)=>{
  const url=String(input),visit=(visits.get(url)??0)+1;visits.set(url,visit);calls.push({url,method:init.method})
  let packet
  if(url.endsWith('/api/token/noauth'))packet={body:JSON.stringify({access_token:'synthetic-hermetic-public-session',token_type:'Bearer',expires_in:3600,ShouldRedirect:false}),status:200,headers:{'content-type':'application/json'},url}
  else{const group=byURL.get(url);assert.ok(group,'Uncaptured acquisition forbidden: '+url);const p=group[Math.min(visit-1,group.length-1)];packet={body:Buffer.from(p.bodyBase64,'base64'),status:p.status,headers:{...p.headers},url:p.responseUrl}}
  assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');change(packet,url,visit,init)
  return Object.defineProperty(new Response(packet.body,{status:packet.status,headers:packet.headers}),'url',{value:packet.url})
 }})
 return{jobs,calls,visits,audit:jobs[0]?.nativeCollectionEvidence??jobs.nativeCollectionEvidence,evidence:readInventoryEvidence(jobs)}
}

test('Current Britannia public lifecycle and full DOCX qualification recover both real production vacancies',async()=>{
 const r=await replay();assert.equal(r.jobs.length,2);assert.equal(r.calls.length,45)
 assert.equal(r.evidence.status,'complete-inventory');assert.equal(r.evidence.listingComplete,true);assert.equal(r.evidence.reportedTotal,2);assert.equal(r.evidence.indiaFacetCount,2)
 assert.equal(r.audit.configuredPublicInventoryComplete,true);assert.equal(r.audit.finalCensusAfterClosingDetails,true);assert.equal(r.audit.closingProgramsReconciled,true)
 assert.equal(r.audit.sourceScopeComplete,false);assert.equal(sourceLifecycleCleanupForbidden(r.jobs),true)
 assert.equal(r.visits.get(roleProgram),2);assert.equal(r.visits.get(doc.url),2);assert.equal(r.visits.get(FILTERED_JOBS_URL),2)
 const job=r.jobs.find(j=>j.jobId===offered);assert.equal(job.nativeSourceRecord.nativeDetail.JobStatus,'Offered');assert.equal(job.nativePublicApplicationStatus,'available')
 assert.equal(job.nativeDescriptionDocument.text,doc.text);assert.equal(job.nativeDescriptionDocument.bodySHA256,doc.sha256);assert.equal(job.nativeDescriptionDocument.localModelsUsed,false)
 assert.equal(job.nativeDescriptionDocument.ocrUsed,false);assert.equal(job.location,'Barabanki, Uttar Pradesh, India')
 assert.ok(r.jobs.every(j=>j.nativeRoleClosingReconciled&&j.sourceDetailComplete&&j.sourceListingComplete&&j.applicationSubmitted===false))
})

for(const status of ['Closed','Inactive'])test('Current Britannia verified '+status+' application state is excluded without inventing an open vacancy',async()=>{
 const r=await replay((p,url)=>{if(url===detailURL){const v=JSON.parse(p.body);v.JobStatus=status;p.body=JSON.stringify(v)}})
 assert.equal(r.jobs.length,1);assert.equal(r.evidence.listingComplete,true);assert.equal(r.audit.confirmedUnavailableRecords,1)
 assert.equal(r.calls.some(c=>c.url===doc.url),false)
})

test('Current Britannia unknown workflow state remains an unresolved record',async()=>{
 const r=await replay((p,url)=>{if(url===detailURL){const v=JSON.parse(p.body);v.JobStatus='Unreviewed';p.body=JSON.stringify(v)}})
 assert.equal(r.jobs.length,1);assert.equal(r.evidence.listingComplete,false);assert.equal(r.audit.unresolvedRecords,1)
})

test('Current Britannia changed role-owned DOCX bytes cannot borrow its reviewed full text',async()=>{
 const r=await replay((p,url)=>{if(url===doc.url)p.body=Buffer.concat([p.body,Buffer.from('\nchanged')])})
 assert.equal(r.jobs.length,1);assert.equal(r.evidence.listingComplete,false);assert.ok(r.audit.reasons.some(s=>s.includes('description document entity changed')))
})

test('Current Britannia unreviewed document URL is never acquired',async()=>{
 const bad='https://example.com/unread.docx'
 const r=await replay((p,url)=>{if(url===detailURL){const v=JSON.parse(p.body);v.JobDescriptionBlobUrl=bad;p.body=JSON.stringify(v)}})
 assert.equal(r.jobs.length,1);assert.equal(r.evidence.listingComplete,false);assert.equal(r.calls.some(c=>c.url===bad),false)
})

test('Current Britannia new video criteria remain held',async()=>{
 const r=await replay((p,url)=>{if(url===detailURL){const v=JSON.parse(p.body);v.JobDescriptionVideoUrl='https://example.com/unread.mp4';p.body=JSON.stringify(v)}})
 assert.equal(r.jobs.length,1);assert.equal(r.evidence.listingComplete,false)
})

test('Current Britannia complete closing criteria are compared with their opening values',async()=>{
 const r=await replay((p,url,visit)=>{if(url===detailURL&&visit===2){const v=JSON.parse(p.body);v.Skills=[...v.Skills,'changed'];p.body=JSON.stringify(v)}})
 assert.equal(r.evidence.listingComplete,false);assert.equal(r.jobs.length,1)
})

test('Current Britannia a final native membership change cannot borrow the opening count',async()=>{
 const r=await replay((p,url,visit)=>{if(url===FILTERED_JOBS_URL&&visit===2){const v=JSON.parse(p.body);v.Result.pop();v.Total--;p.body=JSON.stringify(v)}})
 assert.equal(r.evidence.listingComplete,false);assert.ok(r.audit.reasons.includes('final-configured-native-inventory-changed'))
})

test('Current Britannia final corporate hiring paths must remain reconciled',async()=>{
 const r=await replay((p,url,visit)=>{if(url===OFFICIAL_CAREERS_URL&&visit===3)p.body=p.body.toString().replace('</body>','<a href="https://example.com/jobs">Other jobs</a></body>')})
 assert.equal(r.evidence.listingComplete,false);assert.ok(r.audit.reasons.includes('corporate-hiring-scope-changed'))
})

test('Current Britannia closing renderer program drift stops completion',async()=>{
 await assert.rejects(replay((p,url,visit)=>{if(url===roleProgram&&visit===2)p.body=Buffer.concat([p.body,Buffer.from('\nchanged')])}),/public role program bytes changed/)
})

test('Current Britannia caller caps preserve the complete-census coverage gap',async()=>{
 const r=await replay(undefined,{maxJobs:1});assert.equal(r.jobs.length,1);assert.equal(r.evidence.listingComplete,false)
})

test('Current Britannia document reads omit authorization and preserve opaque cancellation',async()=>{
 const controller=new AbortController(),reason=Object.freeze({cancel:'declared DOCX'})
 await assert.rejects(replay((_p,url,_visit,init)=>{if(url===doc.url){assert.equal(new Headers(init.headers).has('authorization'),false);controller.abort(reason)}},{signal:controller.signal}),e=>e===reason)
})

for(const status of [403,429])test('Current Britannia document HTTP '+status+' stops all later requests',async()=>{
 let denied=false
 await assert.rejects(replay((p,url)=>{assert.equal(denied,false);if(url===doc.url){denied=true;p.status=status;p.body='denied'}}),e=>e.status===status)
 assert.equal(denied,true)
})

test('Current Britannia zero caller cap performs no public reads',async()=>{
 const r=await replay(undefined,{maxJobs:0});assert.equal(r.jobs.length,0);assert.equal(r.calls.length,0);assert.equal(r.evidence.listingComplete,false)
})

