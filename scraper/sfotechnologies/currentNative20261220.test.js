import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {inspectCurrentSfo,runCurrentSfo,createSfoPacedFetch} from './currentNative20261220.js'

const packet=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-careers-20261220.json.gz',import.meta.url))))
const html=Buffer.from(packet.bodyBase64,'base64').toString('utf8')
const response=body=>Object.defineProperty(new Response(body,{status:200,headers:{'content-type':'text/html; charset=utf-8'}}),'url',{value:packet.url})
const collect=async bodies=>{
 const original=globalThis.fetch,calls=[]
 globalThis.fetch=async(url,init)=>{calls.push({url,init});assert.equal(url,packet.url);return response(bodies[Math.min(calls.length-1,bodies.length-1)])}
 try{return{jobs:await run({fetchImpl:globalThis.fetch,requestIntervalMs:1100}),calls}}
 finally{globalThis.fetch=original}
}

test('current SFO retains every native row and full complex criteria without inventing India',async()=>{
 const {jobs,calls}=await collect([html])
 assert.equal(jobs.length,0,'Rows without job-level country must remain observations')
 assert.equal(calls.length,2)
 const audit=jobs.nativeCollectionEvidence
 assert.equal(audit.observedRecordCount,30)
 assert.equal(audit.observations.length,30)
 assert.equal(audit.observations.filter(row=>row.country===null).length,30)
 const optronics=audit.observations.find(row=>row.title==='System Engineer- Optronics')
 assert(optronics,'The old parser silently skipped this complex table row')
 assert.match(optronics.criteriaText,/Experience is program management \(Preferred\)/)
 assert.match(optronics.criteriaText,/Mil Qualification of products/)
 assert.match(optronics.nativeSourceRecord.rowHTML,/system engineering/)
 assert.equal(audit.opening.originalHTML,html)
 assert.equal(audit.closing.originalHTML,html)
 assert.equal(audit.companyGlobalTotal,null)
 assert.equal(audit.companyIndiaTotal,null)
 assert.equal(audit.lifecycleCleanupAllowed,false)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
 assert.equal(readInventoryEvidence(jobs).indiaFacetCount,null)
})

test('a changed closing requirement holds the affected role and preserves both complete pages',async()=>{
 const changed=html.replace('Chartered Accountants','Chartered Accountants with five years of statutory audit experience')
 const {jobs}=await collect([html,changed]),audit=jobs.nativeCollectionEvidence
 assert.equal(audit.observations.length,30)
 assert.equal(audit.observations.filter(row=>row.holds.includes('native-row-changed-during-closing')).length,1)
 assert.equal(audit.listingComplete,false)
 assert.equal(audit.opening.originalHTML,html)
 assert.equal(audit.closing.originalHTML,changed)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
})

test('duplicate and incomplete table rows remain isolated evidence holds',()=>{
 const original=inspectCurrentSfo(html),row=original.observations[0].nativeSourceRecord.rowHTML
 const duplicate=inspectCurrentSfo(html.replace(row,row+row))
 assert.equal(duplicate.observations.length,31)
 assert.equal(duplicate.observations.filter(item=>item.holds.includes('duplicate-native-row-identity')).length,2)
 const incomplete=inspectCurrentSfo(html.replace(row,row.replace(/<td>2-5 yrs<\/td>/,'<td></td>')))
 assert.equal(incomplete.observations.length,30)
 assert.equal(incomplete.observations.filter(item=>item.holds.includes('native-row-columns-unqualified')).length,1)
 assert.equal(incomplete.observations.filter(item=>item.criteriaDataComplete).length,29)
})

test('hidden and externally supplemented criteria cannot qualify as complete local criteria',()=>{
 const original=inspectCurrentSfo(html),row=original.observations[0].nativeSourceRecord.rowHTML
 const hidden=inspectCurrentSfo(html.replace(row,row.replace('<tr>','<tr hidden>')))
 assert.equal(hidden.observations.length,30)
 assert.equal(hidden.observations.filter(item=>item.holds.includes('inactive-native-row-or-cell')).length,1)
 const linked=inspectCurrentSfo(html.replace(row,row.replace('B.Tech, MBA','B.Tech, MBA <a href="https://sfotechnologies.net/requirements.pdf">Mandatory qualification requirements</a>')))
 assert.equal(linked.observations.filter(item=>item.holds.includes('unreviewed-linked-or-embedded-criteria')).length,1)
 assert.equal(linked.observations[0].criteriaDataComplete,false)
})

test('an unrelated title, detached tab or changed table columns is rejected',()=>{
 assert.throws(()=>inspectCurrentSfo(html.replaceAll('SFO Technologies','Other Company')),/publisher title changed/)
 assert.throws(()=>inspectCurrentSfo(html.replace('href="#tab4info"','href="#different"')),/tab declaration changed/)
 assert.throws(()=>inspectCurrentSfo(html.replace('<td>Skillset</td>','<td>Unreviewed eligibility</td>')),/table columns changed/)
})

test('denial, redirects and wrong MIME stop before body consumption and never trigger a second read',async()=>{
 for(const [status,mime,headers] of [[403,'text/html',{}],[429,'text/html',{}],[302,'text/html',{location:packet.url}],[200,'application/json',{}],[200,'text/html',{'cf-mitigated':'challenge'}]]){
  let calls=0,reads=0,cancels=0
  const fetchImpl=async()=>{calls++;return{status,url:packet.url,headers:new Headers({'content-type':mime,...headers}),body:{getReader(){reads++;throw Error('Rejected response must not be consumed')},cancel(){cancels++;return Promise.resolve()}}}}
  await assert.rejects(()=>runCurrentSfo({fetchImpl,requestIntervalMs:0}),error=>error.abortRetries===true)
  assert.equal(calls,1);assert.equal(reads,0);assert.equal(cancels,1)
 }
})

test('caller abort, a source deadline, and a zero cap cannot produce a completed census',async()=>{
 const controller=new AbortController(),reason=Error('caller stopped');controller.abort(reason)
 let calls=0
 const fetchImpl=async()=>{calls++;return new Promise(()=>{})}
 await assert.rejects(()=>runCurrentSfo({fetchImpl,signal:controller.signal}),error=>error===reason)
 assert.equal(calls,0)
 const capped=await runCurrentSfo({fetchImpl,maxJobs:0})
 assert.equal(calls,0);assert.equal(readInventoryEvidence(capped).status,'coverage-gap')
 assert.equal(readInventoryEvidence(capped).listingComplete,false)
 await assert.rejects(()=>runCurrentSfo({fetchImpl,sourceTimeoutMs:25}),/deadline exceeded/)
 assert.equal(calls,1)
})

test('physical dispatch rechecks an early timer and measures the interval from the actual start',async()=>{
 let time=0,sleeps=0
 const starts=[],fetchImpl=async()=>{starts.push(time);return 'captured'}
 const read=createSfoPacedFetch(fetchImpl,1100,{clock:()=>time,sleep:async milliseconds=>{sleeps++;time+=sleeps===1?milliseconds-3:milliseconds}})
 await read(packet.url,{})
 await read(packet.url,{})
 assert.deepEqual(starts,[0,1100])
 assert.equal(sleeps,2)
})

test('live default cannot lower pacing and cancellation during a wait prevents another dispatch',async()=>{
 assert.throws(()=>createSfoPacedFetch(globalThis.fetch,1000),/dispatch pacing/)
 const controller=new AbortController(),reason=Error('cancel pacing');let calls=0
 const read=createSfoPacedFetch(async()=>{calls++},1100,{clock:()=>0,sleep:async()=>{controller.abort(reason)}})
 await read(packet.url,{signal:controller.signal})
 await assert.rejects(()=>read(packet.url,{signal:controller.signal}),error=>error===reason)
 assert.equal(calls,1)
})
