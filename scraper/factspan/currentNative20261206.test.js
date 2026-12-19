import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(await readFile(new URL('./fixtures/current-native-20261206.json.gz',import.meta.url))))
const packets=fixture.captures.flatMap(c=>c.packets),PAGE='https://www.factspan.com/current-opening-jobs/',CAREERS='https://www.factspan.com/careers/'
const API='https://api.oorwin.ai/api/v2/careers',LIST=API+'/getJobList',DETAIL=API+'/job_view',BOARD='https://factspan.oorwin.ai/'
const originalRows=JSON.parse(packets.find(p=>p.url===LIST).body).data.list_details.data,FIRST=originalRows[0].computed_sha1_job_id
function transport(change=body=>body,extra=[]){
 const calls=[]
 const fetchImpl=async(url,options={})=>{
  const method=options.method||'GET',requestBody=options.body?JSON.parse(options.body):null
  assert.ok(method==='GET'||method==='POST'&&[API,LIST,DETAIL].includes(url),'undeclared read')
  const packet=[...extra,...packets].find(p=>p.url===url&&(p.method||'GET')===method&&JSON.stringify(p.requestBody||null)===JSON.stringify(requestBody))
   ||url===LIST&&Number.isInteger(requestBody?.page)&&requestBody.page>1&&packets.find(p=>p.url===LIST)
  assert.ok(packet,'no current fixture for '+url+' '+JSON.stringify(requestBody));calls.push({url,method,requestBody})
  const occurrence=calls.filter(c=>c.url===url&&JSON.stringify(c.requestBody)===JSON.stringify(requestBody)).length
  const value=change(packet.body,url,requestBody,occurrence),body=typeof value==='string'?value:value.body,status=typeof value==='string'?200:value.status
  const response=new Response(body,{status});Object.defineProperty(response,'url',{value:url});return response
 }
 return {calls,fetchImpl}
}
async function invoke(io,options={}){const old=globalThis.fetch;globalThis.fetch=io.fetchImpl;try{return await run({fetchImpl:io.fetchImpl,sourceTimeoutMs:5000,...options})}finally{globalThis.fetch=old}}

test('the active Oorwin frame returns all eight current India roles instead of a shell default',async()=>{
 const io=transport(),jobs=await invoke(io)
 assert.equal(jobs.length,8)
 assert.equal(readInventoryEvidence(jobs)?.status,'complete-inventory')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(jobs.nativeCollectionEvidence.nativeInventoryCount,8)
 assert.deepEqual(jobs.nativeCollectionEvidence.heldRecords,[])
 assert.equal(jobs[0].title,'ML Ops Engineer')
 assert.equal(jobs[0].postingDate,'2026-12-03')
 assert.equal(jobs[0].closingDate,null)
 assert.ok(jobs[0].jobDescription.includes('Python, SQL - Mandatory'))
 assert.equal(jobs.find(j=>j.title.startsWith('EPIC BI')).location,'India')
 assert.ok(jobs.every(j=>j.countryCode==='IN'&&j.sourceEmployerVerified&&j.sourceDetailComplete))
 assert.equal(io.calls.filter(c=>c.url===DETAIL).length,8)
 assert.equal(io.calls.filter(c=>c.url===LIST).length,2)
})

const mutate=(body,fn)=>{const value=JSON.parse(body);fn(value.data);return JSON.stringify(value)}

test('the listing market title is preserved separately from the native internal grade and widget metadata',async()=>{
 const jobs=await invoke(transport())
 assert.equal(jobs[0].sourceInternalJobTitle,'Associate Principal Analyst')
 assert.equal(jobs[0].company,'Factspan')
 assert.equal(jobs[0].jobUrl,BOARD+'#/careers/index.html/job/details/'+FIRST)
 assert.equal(jobs[0].applyUrl,BOARD+'#/careers/index.html/job/'+FIRST)
 assert.equal(jobs[0].sourcePostingDate,'03/12/2026')
})

for(const [label,change] of [
 ['hidden corporate frame',body=>body.replace('<iframe src="https://factspan.oorwin.ai/','<iframe hidden src="https://factspan.oorwin.ai/')],
 ['cross-tenant frame',body=>body.replace('https://factspan.oorwin.ai/#/careers/index.html','https://other.oorwin.ai/#/careers/index.html')],
 ['additional active frame',body=>body.replace('</body>','<iframe srcdoc="&lt;h1&gt;Jobs&lt;/h1&gt;"></iframe></body>')],
 ['additional recruitment link',body=>body.replace('</body>','<a href="https://other.example/jobs">Job openings</a></body>')],
 ['additional recruitment button',body=>body.replace('</body>','<button onclick="window.open(\'https://other.example/jobs\', \'_blank\')">Jobs</button></body>')],
])test(label+' leaves public scope unqualified before native reads',async()=>{
 const io=transport((body,url)=>url===PAGE?change(body):body)
 await assert.rejects(invoke(io),/frame|scope|navigation|handoff/)
 assert.deepEqual(io.calls.map(c=>c.url),[PAGE])
})

test('hidden alternate markup does not invent another public inventory',async()=>{
 const io=transport((body,url)=>url===PAGE?body.replace('</body>','<template><iframe src="https://other.example/jobs"></iframe><a href="https://other.example/jobs">Jobs</a></template></body>'):body)
 assert.equal((await invoke(io)).length,8)
})

for(const suffix of ['runtime.e3641ad9e13437db.js','main.82a4ad191f60e821.js','3437.478928f195ed59a9.js','2749.26a93405f2fbd37b.js'])test('changed '+suffix.split('.')[0]+' controller cannot certify inventory',async()=>{
 const io=transport((body,url)=>url===BOARD+suffix?body+'\n// new controller':body)
 await assert.rejects(invoke(io),/controller/)
 assert.equal(io.calls.some(c=>c.url===API),false)
})

for(const [label,change] of [
 ['different native employer',d=>{d.company_details.details.name='Other Employer'}],
 ['different native tenant',d=>{d.company_id=4200}],
 ['additional native job board',d=>{d.career_portal_settings.show_other_jobboards=1}],
 ['different native view',d=>{d.career_portal_settings.job_view_template='template_1'}],
])test(label+' cannot qualify the public contract',async()=>{
 const io=transport((body,url)=>url===API?mutate(body,change):body)
 await assert.rejects(invoke(io),/employer|template|boards/)
 assert.equal(io.calls.some(c=>c.url===LIST),false)
})

for(const [label,change] of [
 ['missing total',d=>{delete d.list_details.total}],
 ['truncated native page',d=>{d.list_details.data.pop()}],
 ['duplicate native identity',d=>{d.list_details.data[1]={...d.list_details.data[0]}}],
 ['wrong current page',d=>{d.list_details.current_page=2}],
 ['inconsistent last page',d=>{d.list_details.last_page=2}],
 ['listing employer mismatch',d=>{d.list_details.other_info.company_details.name='Other'}],
])test(label+' is not a complete or empty inventory',async()=>{
 const io=transport((body,url)=>url===LIST?mutate(body,change):body)
 await assert.rejects(invoke(io),/pagination|truncated|identity|employer/)
 assert.equal(io.calls.some(c=>c.url===DETAIL),false)
})

for(const [label,change] of [
 ['detail employer mismatch',d=>{d.arrCompanyDetails.name='Other Employer'}],
 ['detail title mismatch',d=>{d.job_details.title='Other role'}],
 ['unknown country',d=>{d.job_details.country=null}],
 ['conflicting country',d=>{d.job_details.country='United States';d.job_details.country_id=1}],
 ['missing required criteria',d=>{d.job_details.job_description='<p>'+('A complete responsibilities overview without qualifications. '.repeat(20))+'</p>'}],
 ['hidden required description',d=>{d.job_details.job_description='<div hidden>'+d.job_details.job_description+'</div>'}],
 ['unpublished role',d=>{d.is_publish=false}],
 ['invalid native date',d=>{d.job_details.cp_published_on='31/02/2026'}],
 ['changed native date',d=>{d.job_details.cp_published_on='01/12/2026'}],
 ['unreviewed expiry',d=>{d.job_details.validThrough='2026-01-01'}],
])test(label+' holds that role and forbids cleanup',async()=>{
 const io=transport((body,url,request)=>url===DETAIL&&request.job_id===FIRST?mutate(body,change):body),jobs=await invoke(io)
 assert.equal(jobs.length,7);assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,1)
 assert.equal(readInventoryEvidence(jobs)?.status,'discovery-only');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(jobs.nativeCollectionEvidence.indiaRecords,null)
 assert.ok(jobs.every(job=>job.sourceScopeComplete===false))
})

test('unknown countries on all records do not become a verified India zero',async()=>{
 const io=transport((body,url)=>url===DETAIL?mutate(body,d=>{d.job_details.country=null}):body),jobs=await invoke(io)
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs)?.status,'coverage-gap');assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('explicit complete public zero requires both matching censuses',async()=>{
 const io=transport((body,url)=>url===LIST?mutate(body,d=>{d.list_details.total=0;d.list_details.data=[]}):body),jobs=await invoke(io)
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs)?.status,'verified-empty');assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(io.calls.filter(c=>c.url===LIST).length,2);assert.equal(io.calls.filter(c=>c.url===DETAIL).length,0)
})

test('the closing census must agree with the opening census',async()=>{
 const io=transport((body,url,request,count)=>url===LIST&&count===2?mutate(body,d=>{d.list_details.data[0].title='Changed title'}):body)
 await assert.rejects(invoke(io),/closing native inventory/)
})

for(const status of [403,429])test('detail '+status+' stops before all later requests',async()=>{
 const io=transport((body,url,request)=>url===DETAIL&&request.job_id===FIRST?{body:'Access denied',status}:body)
 await assert.rejects(invoke(io),error=>error.status===status&&error.abortRetries===true)
 assert.equal(io.calls.filter(c=>c.url===DETAIL).length,1);assert.equal(io.calls.filter(c=>c.url===LIST).length,1)
})

test('pre-cancelled reads issue no requests',async()=>{
 const controller=new AbortController();controller.abort();const io=transport()
 await assert.rejects(invoke(io,{signal:controller.signal}));assert.equal(io.calls.length,0)
})

test('a detail bound never certifies the unread remainder',async()=>{
 const io=transport();await assert.rejects(invoke(io,{maxDetails:7}),/bound/);assert.equal(io.calls.some(c=>c.url===DETAIL),false)
})

test('a result bound preserves a cleanup hold',async()=>{
 const jobs=await invoke(transport(),{maxJobs:2});assert.equal(jobs.length,2);assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,6);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('public pages after the first fifteen are enumerated and reconciled',async()=>{
 const rows=originalRows.map(r=>({...r})),extra=[]
 for(const original of originalRows){
  const id=original.id+10000,hash='f'+original.computed_sha1_job_id.slice(1),row={...original,id,encid:id,computed_sha1_job_id:hash,code:original.code+'-2',title:original.title+' II'}
  rows.push(row)
  const originalPacket=packets.find(p=>p.url===DETAIL&&p.requestBody.job_id===original.computed_sha1_job_id)
  extra.push({...originalPacket,requestBody:{sub_domain:'factspan',job_id:hash,view_type:'1'},body:mutate(originalPacket.body,d=>{Object.assign(d.job_details,{id,computed_sha1_job_id:hash,code:row.code,title:row.title})})})
 }
 const io=transport((body,url,request)=>url===LIST?mutate(body,d=>{d.list_details.total=16;d.list_details.last_page=2;d.list_details.current_page=request.page;d.list_details.data=rows.slice((request.page-1)*15,request.page*15)}):body,extra)
 const jobs=await invoke(io);assert.equal(jobs.length,16);assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,true)
 assert.deepEqual(io.calls.filter(c=>c.url===LIST).map(c=>c.requestBody.page),[1,2,1,2])
})
