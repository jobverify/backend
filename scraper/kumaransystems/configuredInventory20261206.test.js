import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-native-20261206.json.gz',import.meta.url))))
const board='https://careers.kumaran.com/jobs/Careers'
const list='https://careers.kumaran.com/recruit/v2/public/Job_Openings?source=CareerSite&pagename=Careers'
const rss=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/declared-rss-current-20261206.json.gz',import.meta.url))))
const detail=id=>`https://careers.kumaran.com/recruit/v2/public/Job_Openings/${id}?source=CareerSite&pagename=Careers`
async function replay(change=()=>{}){
 const calls=[],visits=new Map()
 const jobs=await run({requestIntervalMs:0,now:fixture.capturedAt,fetchImpl:async(url,init)=>{
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const index=visits.get(url)??0;visits.set(url,index+1)
  const p=structuredClone(url===rss.url?rss:fixture.packets.filter(r=>r.url===url)[index]);assert.ok(p,'only captured current receipt: '+url)
  calls.push(url);change(p,index,calls)
  return Object.defineProperty(new Response(p.body,{status:p.status,headers:p.headers}),'url',{value:p.responseURL})
 }})
 return{jobs,calls,audit:jobs.nativeCollectionEvidence}
}
test('Kumaran complete current public census qualifies49 full India roles with company-wide totals unknown',async()=>{
 const{jobs,audit}=await replay(),evidence=readInventoryEvidence(jobs)
 assert.equal(jobs.length,49);assert.equal(evidence.status,'complete-inventory',JSON.stringify({coverageIssues:audit.coverageIssues,native:audit.nativeInventoryEvidence}));assert.equal(evidence.reportedTotal,69)
 assert.equal(evidence.indiaFacetCount,49);assert.equal(evidence.listingComplete,true);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(audit.configuredPublicRecordCount,69);assert.equal(audit.sourceScopeComplete,true)
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
 assert.ok(jobs.every(j=>j.sourceScopeComplete&&j.sourceListingComplete&&j.sourceDetailComplete&&j.sourceClosingQualified))
})
test('Kumaran final portal/API membership runs after all closing native details and publisher proof',async()=>{
 const{calls}=await replay();assert.deepEqual(calls.slice(-2),[board,list]);assert.equal(calls.length,128)
 assert.equal(calls.filter(u=>u===rss.url).length,1)
})
test('Kumaran reconciles the declared RSS feed and holds any additional advertised vacancy',async()=>{
 const{jobs,audit}=await replay(p=>{if(p.url===rss.url)p.body=p.body.replaceAll('31840000022577516','31840000999999999')})
 assert.equal(jobs.length,49);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(audit.declaredRssReconciled,false);assert.match(audit.coverageIssues.join(';'),/rss.*identit/i)
})
test('Kumaran rejects another rendered recruiting link inserted into the native page configuration',async()=>{
 await assert.rejects(replay(p=>{if(p.url===board){const before=p.body;p.body=p.body.replaceAll('Current Openings','Unreviewed Additional Jobs');assert.notEqual(p.body,before)}}),/board.*changed|scope|handoff/i)
})
test('Kumaran cannot qualify complete scope when a foreign native detail retains unknown additional geography',async()=>{
 const{jobs}=await replay(p=>{if(p.url===detail('31840000022577516')){const d=JSON.parse(p.body);d.data[0].Job_Location=['Unresolved worksite'];p.body=JSON.stringify(d)}})
 assert.equal(jobs.length,49);assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.match(jobs.nativeCollectionEvidence.nativeInventoryEvidence.reason,/native-india-scope-unresolved/)
})
test('Kumaran retains full criteria quarantine as a concrete completeness hold',async()=>{
 const{jobs,audit}=await replay(p=>{if(p.url===detail('31840000021820136')){const d=JSON.parse(p.body);d.data[0].Mandatory_Certification='Unreviewed additional qualification';p.body=JSON.stringify(d)}})
 assert.equal(jobs.length,48);assert.equal(audit.heldRecords.length,1);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
test('Kumaran holds the affected role if the separately published RSS requirements disagree',async()=>{
 const{jobs,audit}=await replay(p=>{if(p.url===rss.url)p.body=p.body.replace('Proven experience managing end-to-end delivery','Changed mandatory experience managing end-to-end delivery')})
 assert.equal(jobs.length,48);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.ok(!jobs.some(job=>job.jobId==='31840000018060022'))
 const held=audit.heldRecords.find(record=>record.jobId==='31840000018060022');assert.ok(held)
 assert.equal(held.reason,'declared-rss-native-criteria-not-reconciled');assert.deepEqual(held.opening,held.closing)
 assert.ok(held.rss.description.includes('Changed mandatory experience managing end-to-end delivery'))
 assert.ok(audit.coverageIssues.includes('declared-rss-native-criteria-not-reconciled:31840000018060022'))
})
test('Kumaran preserves a denied RSS response and stops before another request to that origin',async()=>{
 const calls=[]
 await assert.rejects(replay((p,index,reads)=>{calls.splice(0,calls.length,...reads);if(p.url===rss.url){p.status=403;p.headers={'content-type':'text/html','x-receipt':'captured-denial-mutation'};p.body='Access denied'}}),error=>error.status===403&&error.abortRetries===true)
 assert.equal(calls.at(-1),rss.url);assert.equal(calls.filter(url=>url===board).length,1)
})
for(const[name,html]of[
 ['onclick recruitment','<button onclick="location.href=\'https://other.example/jobs\'">More jobs</button>'],
 ['iframe recruitment','<iframe src="https://other.example/jobs"></iframe>'],
 ['srcdoc recruitment','<iframe srcdoc="&lt;a href=&quot;https://other.example/jobs&quot;&gt;More jobs&lt;/a&gt;"></iframe>'],
])test('Kumaran rejects additional current board '+name,async()=>{
 await assert.rejects(replay(p=>{if(p.url===board)p.body=p.body.replace('</body>',html+'</body>')}),/additional|handoff|scope|board.*changed/i)
})
