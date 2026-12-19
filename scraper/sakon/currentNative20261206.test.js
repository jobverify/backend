import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(await readFile(new URL('./fixtures/current-native-20261206.json.gz',import.meta.url))))
const PAGE='https://www.sakon.com/join-us',API='https://api.lever.co/v0/postings/sakon'
const CLIENT=fixture.packets.find(p=>p.url.endsWith('module_careers-n-jobs.min.js')).url
const DETAIL='https://jobs.lever.co/sakon/9cde5c55-1031-41b0-bc39-302d802389c8'
const packets=new Map(fixture.packets.map(p=>[p.url,p]))
function transport(change=body=>body,extra=[]){
 const calls=[],responses=new Map([...packets,...extra])
 const fetchImpl=async(url,options={})=>{
  assert.equal(options.method||'GET','GET');assert.ok(responses.has(url),'undeclared request '+url);calls.push(url)
  const value=change(responses.get(url).body,url,calls.filter(x=>x===url).length),body=typeof value==='string'?value:value.body,status=typeof value==='string'?200:value.status
  const response=new Response(body,{status});Object.defineProperty(response,'url',{value:url});return response
 }
 return {calls,fetchImpl}
}
async function invoke(io,options={}){const old=globalThis.fetch;globalThis.fetch=io.fetchImpl;try{return await run({fetchImpl:io.fetchImpl,sourceTimeoutMs:5000,...options})}finally{globalThis.fetch=old}}

test('hidden default is resolved through the declared full Lever feed and current US detail',async()=>{
 const io=transport(),jobs=await invoke(io),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs)?.status,'verified-empty')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(audit.nativeInventoryCount,1);assert.equal(audit.indiaRecords,0);assert.equal(audit.foreignRecords,1)
 assert.deepEqual(audit.heldRecords,[]);assert.equal(audit.sourceScopeComplete,true)
 assert.deepEqual(io.calls,[PAGE,CLIENT,API,DETAIL,API])
})

const nativeRows=()=>JSON.parse(packets.get(API).body)
const changeRows=(body,change)=>{const rows=JSON.parse(body);change(rows);return JSON.stringify(rows)}
const requirements='<ul><li>Experience handling confidential documents and accurately maintaining electronic records.</li><li>Strong communication skills and ability to complete assigned work within agreed deadlines.</li></ul>'
function indiaBody(body,url,criteria=true){
 if(url!==API&&url!==DETAIL)return body
 let value=body.replaceAll('Burlington, VT','Pune, India').replaceAll('Burlington, Vermont','Pune, India')
 if(url===API)value=changeRows(value,rows=>{for(const row of rows){row.country='IN';if(criteria)row.lists.push({text:'Qualifications',content:requirements})}})
 if(url===DETAIL&&criteria)value=value.replace(/(<div\b[^>]*data-qa="ai-disclaimer"[^>]*>)/,'<div class="section page-centered"><h3>Qualifications</h3>'+requirements+'</div>$1')
 return value
}

test('an India role returns its full required criteria and native posting date without an invented expiry',async()=>{
 const io=transport(indiaBody),jobs=await invoke(io)
 assert.equal(jobs.length,1);assert.equal(jobs[0].countryCode,'IN');assert.equal(jobs[0].location,'Pune, India')
 assert.equal(jobs[0].postingDate,'2026-09-14');assert.equal(jobs[0].closingDate,null)
 assert.ok(jobs[0].jobDescription.includes('Strong communication skills'))
 assert.equal(readInventoryEvidence(jobs)?.status,'complete-inventory')
})

test('an India role after a foreign first role is enumerated and returned',async()=>{
 const secondId='1cde5c55-1031-41b0-bc39-302d802389c8',secondURL=DETAIL.replace('9cde5c55', '1cde5c55')
 const second=JSON.parse(indiaBody(packets.get(API).body,API))[0];second.id=secondId;second.hostedUrl=secondURL;second.applyUrl=secondURL+'/apply'
 const detail=indiaBody(packets.get(DETAIL).body,DETAIL).replaceAll('9cde5c55-1031-41b0-bc39-302d802389c8',secondId)
 const io=transport((body,url)=>url===API?JSON.stringify([...nativeRows(),second]):body,[[secondURL,{body:detail}]]),jobs=await invoke(io)
 assert.equal(jobs.length,1);assert.equal(jobs[0].jobId,secondId)
 assert.equal(jobs.nativeCollectionEvidence.nativeInventoryCount,2);assert.equal(jobs.nativeCollectionEvidence.foreignRecords,1)
 assert.ok(io.calls.indexOf(secondURL)>io.calls.indexOf(DETAIL))
})

test('the declared full feed may prove a genuine global empty inventory',async()=>{
 const io=transport((body,url)=>url===API?'[]':body),jobs=await invoke(io)
 assert.equal(readInventoryEvidence(jobs)?.status,'verified-empty');assert.equal(jobs.nativeCollectionEvidence.nativeInventoryCount,0)
 assert.deepEqual(io.calls,[PAGE,CLIENT,API,API])
})

for(const [label,change] of [
 ['unknown country',rows=>{rows[0].country=null}],
 ['invalid country code',rows=>{rows[0].country='XX'}],
 ['multiple locations',rows=>{rows[0].categories.allLocations.push('Pune, India')}],
 ['remote eligibility',rows=>{rows[0].workplaceType='remote'}],
])test(label+' cannot qualify an India-zero inventory',async()=>{
 const io=transport((body,url)=>url===API?changeRows(body,change):body),jobs=await invoke(io)
 assert.equal(readInventoryEvidence(jobs)?.status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(jobs.nativeCollectionEvidence.indiaRecords,null);assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,1)
})

test('country known as India does not replace missing required criteria',async()=>{
 const io=transport((body,url)=>indiaBody(body,url,false)),jobs=await invoke(io)
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs)?.status,'coverage-gap')
 assert.equal(jobs.nativeCollectionEvidence.knownIndiaRecords,1);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

for(const [label,replace] of [
 ['impossible posting date',body=>body.replace('"datePosted" : "2026-09-14"','"datePosted" : "2026-02-31"')],
 ['expired native closing date',body=>body.replace('"datePosted" : "2026-09-14"','"datePosted" : "2026-09-14", "validThrough": "2026-01-01"')],
])test(label+' cannot produce a qualified India role',async()=>{
 const io=transport((body,url)=>url===DETAIL?replace(indiaBody(body,url)):indiaBody(body,url)),jobs=await invoke(io)
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs)?.status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('a mismatched employer stays held despite matching tenant and title',async()=>{
 const io=transport((body,url)=>url===DETAIL?body.replace('"name": "Sakon"','"name": "Other Company"'):body),jobs=await invoke(io)
 assert.equal(readInventoryEvidence(jobs)?.status,'coverage-gap');assert.match(jobs.nativeCollectionEvidence.heldRecords[0].reason,/employer/i)
})

test('hidden description cannot qualify serialized feed content',async()=>{
 const io=transport((body,url)=>url===DETAIL?body.replace('data-qa="job-description"','hidden data-qa="job-description"'):body),jobs=await invoke(io)
 assert.equal(readInventoryEvidence(jobs)?.status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('conflicting native country evidence remains held',async()=>{
 const io=transport((body,url)=>url===DETAIL?body.replace('"addressCountry" : null','"addressCountry" : "IN"'):body),jobs=await invoke(io)
 assert.equal(readInventoryEvidence(jobs)?.status,'coverage-gap');assert.match(jobs.nativeCollectionEvidence.heldRecords[0].reason,/country/i)
})

for(const [label,change] of [
 ['duplicate identity',rows=>rows.push({...rows[0]})],
 ['cross-employer tenant',rows=>{rows[0].hostedUrl=rows[0].hostedUrl.replace('/sakon/','/other/')}],
])test(label+' invalidates the native inventory before details',async()=>{
 const io=transport((body,url)=>url===API?changeRows(body,change):body)
 await assert.rejects(invoke(io),/identity|tenant/i);assert.equal(io.calls.includes(DETAIL),false)
})

for(const [label,change] of [
 ['undeclared controller',body=>body.replace('src="'+CLIENT+'"','src="https://www.sakon.com/other.js"')],
 ['inert controller',body=>body.replace('src="'+CLIENT+'"','hidden src="'+CLIENT+'"')],
 ['additional recruitment handoff',body=>body.replace('</body>','<a href="https://other.example/jobs">Other job openings</a></body>')],
 ['additional embedded board',body=>body.replace('</body>','<iframe src="https://jobs.example/sakon"></iframe></body>')],
 ['active inline frame',body=>body.replace('</body>','<iframe srcdoc="&lt;h1&gt;Engineer&lt;/h1&gt;"></iframe></body>')],
 ['button recruitment navigation',body=>body.replace('</body>','<button onclick="window.open(\'https://jobs.example/sakon\', \'_blank\')">Explore jobs</button></body>')],
])test(label+' prevents complete scope before native requests',async()=>{
 const io=transport((body,url)=>url===PAGE?change(body):body)
 await assert.rejects(invoke(io),/controller|handoff|scope|embedded/i);assert.deepEqual(io.calls,[PAGE])
})

test('changed controller semantics cannot certify a full array',async()=>{
 const io=transport((body,url)=>url===CLIENT?body+'\n// changed controller':body)
 await assert.rejects(invoke(io),/controller/i);assert.deepEqual(io.calls,[PAGE,CLIENT])
})

test('changed closing inventory prevents lifecycle cleanup',async()=>{
 const io=transport((body,url,count)=>url===API&&count===2?'[]':body)
 await assert.rejects(invoke(io),/closing native inventory changed/i)
})

for(const status of [403,429])test('a detail '+status+' aborts before any closing read',async()=>{
 const io=transport((body,url)=>url===DETAIL?{body:'Denied',status}:body)
 await assert.rejects(invoke(io),error=>error.status===status&&error.abortRetries===true)
 assert.deepEqual(io.calls,[PAGE,CLIENT,API,DETAIL])
})

test('cancellation and a request bound stop before an unbounded inventory read',async()=>{
 const aborted=transport(),controller=new AbortController();controller.abort()
 await assert.rejects(invoke(aborted,{signal:controller.signal}),/abort/i);assert.deepEqual(aborted.calls,[])
 const bounded=transport();await assert.rejects(invoke(bounded,{maxRequests:2}),/request bound/i)
 assert.deepEqual(bounded.calls,[PAGE,CLIENT])
})
