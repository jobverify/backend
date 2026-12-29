import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {BOARD,parseCheckmarxBoard,parseCheckmarxRole} from './nativeContract.js'
import {readNativeData} from './nativeData.js'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-inputs/current-tracking-20261220.json.gz',import.meta.url))))
for(const packet of fixture.packets){
 const bytes=Buffer.from(packet.bodyBase64,'base64')
 assert.equal(bytes.length,packet.bodyBytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),packet.bodySHA256)
 assert.equal(packet.bodyComplete,true);assert.equal(packet.status,200);assert.equal(packet.finalURL,packet.requestedURL)
}
const now=fixture.now,html=Buffer.from(fixture.packets[0].bodyBase64,'base64').toString('utf8')
const rows=readNativeData(html,'COMPANY_POSITIONS_DATA'),indiaIDs=['5D.474','C7.471','E5.D6D']
const changeData=(body,key,mutate)=>body.replace(new RegExp('(\\b'+key+'\\s*=\\s*)([^\\r\\n]+)'),(_match,prefix,line)=>{
 const data=structuredClone(readNativeData(body,key));mutate(data)
 return prefix+JSON.stringify(data).replaceAll('<','\\u003C').replaceAll('>','\\u003E')+(line.match(/[,;]\s*$/)?.[0]||'')
})
const withRows=mutate=>changeData(html,'COMPANY_POSITIONS_DATA',mutate)
const setOfficial=(row,change)=>{const url=new URL(row.url_active_page);change(url);row.url_active_page=url.href;row.url_detected_page=url.href}
// This test transport deliberately reuses the captured opening board for its
// closing response. It is a synthetic stable collection, not a live recheck.
function transport(change){
 const calls=[];let boards=0
 return{calls,fetchImpl:async(url,options)=>{
  assert.ok(options.method==null||options.method==='GET');assert.equal(options.body,undefined)
  const packet=fixture.packets.find(p=>p.requestedURL===url);assert.ok(packet,'Only literally captured native URLs may be read')
  if(url===BOARD)boards++
  calls.push(url)
  const original=Buffer.from(packet.bodyBase64,'base64'),body=change?.(original.toString('utf8'),url,boards)??original
  return Object.defineProperty(new Response(body,{status:200,headers:{'content-type':packet.contentType}}),'url',{value:url})
 }}
}

test('current original app attribution preserves seven native rows and all three public India identities',()=>{
 const board=parseCheckmarxBoard(html,{now})
 assert.deepEqual(board.rows,rows);assert.equal(board.rows.length,7)
 assert.deepEqual(board.rows.filter(r=>r.location.country==='IN'&&!r.is_internal).map(r=>r.uid),indiaIDs)
 assert.equal(board.rows.find(r=>r.uid==='5D.474').url_active_page,'https://checkmarx.com/job-openings/position/5D.474/?isComingFromApp=true')
 assert.equal(board.companyGlobalTotal,null);assert.equal(board.companyIndiaTotal,null)
})

test('original India detail criteria survive app attribution with unknown company scope and disabled cleanup',async()=>{
 const t=transport(),jobs=await run({now,detailConcurrency:1,fetchImpl:t.fetchImpl})
 assert.deepEqual(jobs.map(j=>j.jobId),indiaIDs)
 assert.deepEqual(t.calls,[BOARD,...fixture.packets.slice(1).map(p=>p.requestedURL),BOARD])
 for(const [index,job]of jobs.entries()){
  const packet=fixture.packets[index+1],native=readNativeData(Buffer.from(packet.bodyBase64,'base64').toString('utf8'),'POSITION_DATA')
  assert.deepEqual(job.nativeContentSections,native.custom_fields.details)
  assert.equal(job.nativeRequirementsHtml,native.custom_fields.details.find(f=>f.name==='Requirements').value)
  assert.equal(job.sourceDetailComplete,true);assert.equal(job.sourceDetailStatus,'complete')
  assert.equal(job.country,'India');assert.equal(job.nativeCountry,'IN');assert.equal(job.city,'Pune')
  assert.equal(job.applyUrl,packet.requestedURL);assert.equal(new URL(job.applyUrl).search,'')
  assert.equal(job.sourceListingComplete,false);assert.equal(job.sourceScopeComplete,false);assert.equal(job.lifecycleCleanupAllowed,false)
  assert.equal(job.sourceGlobalJobCount,null);assert.equal(job.sourceIndiaJobCount,null)
  assert.equal(job.postedAt,null);assert.equal(job.postingDate,null);assert.equal(job.closingDate,null)
 }
 assert.match(jobs[0].jobDescription,/Knowledge of NDAs and service agreements/)
 assert.match(jobs[1].jobDescription,/\+5 years of relevant experience working at a software company/)
 assert.match(jobs[2].jobDescription,/5\+ years of hands-on Python development experience/)
 assert.match(jobs[2].jobDescription,/Familiarity with Kubernetes internals/)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.deepEqual(readSourceObservationEvidence(jobs,'checkmarx'),{source:'checkmarx',recordKind:'vacancy-rows',observedRecordCount:7,observedVacancyCount:7,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
 assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
 assert.deepEqual(jobs.nativeCollectionEvidence.openingNativeRows,rows)
 assert.deepEqual(jobs.nativeCollectionEvidence.closingNativeRows,rows)
})

test('app attribution accepts only the observed exact flag without arbitrary keys or repeated values',()=>{
 for(const query of ['?isComingFromApp=false','?isComingFromApp=TRUE','?isComingFromApp=','?isComingFromApp=true&isComingFromApp=true','?isComingFromApp=true&redirect=https%3A%2F%2Fexample.com','?unknown=true']){
  const body=withRows(list=>setOfficial(list.find(r=>r.uid==='5D.474'),url=>{url.search=query}))
  assert.throws(()=>parseCheckmarxBoard(body,{now}),/Native official tracking query changed/,query)
 }
})

test('app attribution cannot relax native employer, role, credential, fragment or canonical identity',()=>{
 for(const [label,mutate,error]of [
  ['official host',row=>setOfficial(row,url=>{url.hostname='example.com'}),/official role identity/],
  ['official role',row=>setOfficial(row,url=>{url.pathname='/job-openings/position/00.000/'}),/official role identity/],
  ['credentials',row=>setOfficial(row,url=>{url.username='other'}),/credentials\/fragment/],
  ['fragment',row=>setOfficial(row,url=>{url.hash='#Hiring'}),/credentials\/fragment/],
  ['native query',row=>{row.url_comeet_hosted_page+='?isComingFromApp=true';row.url_recruit_hosted_page=row.url_comeet_hosted_page},/public role identity/],
  ['employer',row=>{row.company_name='Other company'},/employer mismatch/],
 ])assert.throws(()=>parseCheckmarxBoard(withRows(list=>mutate(list.find(r=>r.uid==='5D.474'))),{now}),error,label)
})

test('missing native country stays held while both healthy India roles survive the same attribution',async()=>{
 const t=transport((body,url)=>url===BOARD?changeData(body,'COMPANY_POSITIONS_DATA',list=>{list.find(r=>r.uid==='5D.474').location.country=''}):body)
 const jobs=await run({now,detailConcurrency:1,fetchImpl:t.fetchImpl})
 assert.deepEqual(jobs.map(j=>j.jobId),['C7.471','E5.D6D'])
 assert.equal(jobs.nativeCollectionEvidence.observations.length,7)
 assert.equal(jobs.nativeCollectionEvidence.heldNativeRows.length,1)
 const held=jobs.nativeCollectionEvidence.heldNativeRows[0]
 assert.equal(held.uid,'5D.474');assert.equal(held.reason,'native-country-missing')
 assert.equal(held.nativeRecord.url_active_page,rows.find(r=>r.uid==='5D.474').url_active_page)
 assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
 assert.equal(t.calls.length,4)
})

test('app attribution does not grant public visibility to an employee-only role',async()=>{
 const t=transport((body,url)=>url===BOARD?changeData(body,'COMPANY_POSITIONS_DATA',list=>{list.find(r=>r.uid==='5D.474').is_internal=true}):body)
 const jobs=await run({now,detailConcurrency:1,fetchImpl:t.fetchImpl})
 assert.deepEqual(jobs.map(j=>j.jobId),['C7.471','E5.D6D'])
 assert.equal(jobs.nativeCollectionEvidence.observations.find(r=>r.uid==='5D.474').nativeSourceRecord.is_internal,true)
 assert.equal(t.calls.length,4)
})

test('incomplete requirements remain incomplete and additional mandatory context is preserved',()=>{
 const packet=fixture.packets[1],original=Buffer.from(packet.bodyBase64,'base64').toString('utf8'),row=rows.find(r=>r.uid==='5D.474')
 const incomplete=changeData(original,'POSITION_DATA',p=>{p.custom_fields.details.find(f=>f.name==='Requirements').value=null})
 const held=parseCheckmarxRole(incomplete,row,{now})
 assert.equal(held.sourceDetailComplete,false);assert.equal(held.jobDescription,null);assert.equal(held.sourceDescription,null)
 const required='A current professional licence is mandatory for every candidate. Evidence of this qualification must be supplied before an offer can be accepted.'
 const additional=changeData(original,'POSITION_DATA',p=>{p.custom_fields.details.push({name:'Mandatory licence',value:'<p>'+required+'</p>',order:4})})
 const complete=parseCheckmarxRole(additional,row,{now})
 assert.equal(complete.sourceDetailComplete,true);assert.ok(complete.jobDescription.includes(required));assert.ok(complete.sourceDescription.includes(required))
})

test('app attribution cannot resolve explicit India and foreign geography contradictions',()=>{
 for(const mutate of [row=>{row.location.state='United States'},row=>{row.location.name='Pune, India / London, United Kingdom'}]){
  assert.throws(()=>parseCheckmarxBoard(withRows(list=>mutate(list.find(r=>r.uid==='5D.474'))),{now}),/India|state/)
 }
})

test('current native full closing reconciliation still rejects stable-ID title drift',async()=>{
 const t=transport((body,url,boards)=>url===BOARD&&boards===2?changeData(body,'COMPANY_POSITIONS_DATA',list=>{list.find(r=>r.uid==='E5.D6D').name+=' changed'}):body)
 await assert.rejects(()=>run({now,detailConcurrency:1,fetchImpl:t.fetchImpl}),/full public board changed during extraction/)
 assert.equal(t.calls.length,5)
})

test('HTTP denial and caller cancellation stop without successful zero or repeated requests',async()=>{
 let calls=0
 await assert.rejects(()=>run({now,fetchImpl:async url=>{calls++;return{status:403,url}}}),/HTTP unavailable: 403/)
 assert.equal(calls,1)
 const controller=new AbortController();controller.abort(Error('Checkmarx caller stopped'))
 await assert.rejects(()=>run({now,signal:controller.signal,fetchImpl:()=>assert.fail('Cancelled source must not fetch')}),/caller stopped/)
})
