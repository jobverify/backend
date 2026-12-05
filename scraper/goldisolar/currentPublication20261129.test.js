import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run,CAREER_PAGE_URL} from './script.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-publication-20261129.json.gz',import.meta.url))))
const html=Buffer.from(fixture.packets.find(row=>row.status===200).bodyBase64,'base64').toString('utf8')

test('genuine eligibility departments are not vacancies with fabricated IDs and a fixed India location',async()=>{
 const calls=[]
 await assert.rejects(run({fetchText:async url=>{calls.push(url);return html}}),error=>{
  assert.equal(error.failureKind,'source_inventory_unavailable');assert.equal(error.lifecycleCleanupAllowed,false)
  const audit=error.nativeCollectionEvidence,raw=audit.sourceNativeRaw[0]
  assert.equal(raw.sourceNativeHtml,html);assert.ok(raw.departmentEligibility.length>1)
  assert.equal(raw.country,null);assert.equal(raw.city,null);assert.equal(raw.jobId,null);assert.equal(raw.fullRoleCriteria,null)
  assert.equal(audit.observedVacancyCount,0);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null)
  assert.equal(audit.formActionURLRead,false);assert.equal(audit.applicationSubmissions,0)
  return true
 })
 assert.deepEqual(calls,[CAREER_PAGE_URL])
})
test('Goldi current publication cannot borrow an inert table or form',async()=>{
 await assert.rejects(run({fetchText:async()=>'<template>'+html+'</template>'}),error=>error.failureKind!=='source_inventory_unavailable')
})
test('new active native Goldi vacancies require review',async()=>{
 const changed=html.replace('</head>','<script type="APPLICATION/LD+JSON">{"@graph":[{"@type":"JobPosting","title":"Engineer"}]}</script></head>')
 assert.notEqual(changed,html)
 await assert.rejects(run({fetchText:async()=>changed}),error=>error.failureKind!=='source_inventory_unavailable')
})
test('a foreign Goldi canonical cannot qualify current intake identity',async()=>{
 const changed=html.replace('</head>','<link rel="CANONICAL" href="https://foreign.invalid/career/"></head>')
 assert.notEqual(changed,html)
 await assert.rejects(run({fetchText:async()=>changed}),error=>error.failureKind!=='source_inventory_unavailable')
})
test('known Goldi refusal metadata precedes body identity',async()=>{
 await assert.rejects(run({fetchText:async()=>({status:403,url:CAREER_PAGE_URL,html:'unread'})}),error=>error.status===403&&error.abortRetries===true)
})
test('Goldi keeps a post-read opaque caller cancellation and starts no second request',async()=>{
 const controller=new AbortController(),reason=Object.freeze({caller:'goldi stopped'});let calls=0,caught
 try{await run({signal:controller.signal,fetchText:async()=>{calls++;controller.abort(reason);return html}})}catch(error){caught=error}
 assert.equal(caught,reason);assert.equal(calls,1)
})
test('Goldi caller cancellation owns a newly supported response metadata failure',async()=>{
 const controller=new AbortController(),reason=Object.freeze({caller:'goldi metadata stopped'});let caught
 try{await run({signal:controller.signal,fetchText:async()=>({status:200,get html(){controller.abort(reason);throw Error('later metadata failure')}})})}catch(error){caught=error}
 assert.equal(caught,reason)
})
test('Goldi native default without a supplied caller signal still has a bounded request',async()=>{
 const saved=globalThis.fetch;let calls=0
 globalThis.fetch=async(url,init)=>{
  calls++;assert.equal(url,CAREER_PAGE_URL);assert.ok(init.signal instanceof AbortSignal)
  return Object.defineProperty(new Response(html,{status:200,headers:{'content-type':'text/html'}}),'url',{value:'https://www.goldisolar.com/career/'})
 }
 try{await assert.rejects(run(),error=>error.failureKind==='source_inventory_unavailable')}finally{globalThis.fetch=saved}
 assert.equal(calls,1)
})
test('full schema JobPosting IRIs also require native vacancy review',async()=>{
 for(const type of ['https://schema.org/JobPosting',['Thing','http://schema.org/JobPosting']]){
  const changed=html.replace('</head>','<script type="application/ld+json">'+JSON.stringify({'@type':type,title:'Engineer'})+'</script></head>')
  assert.notEqual(changed,html)
  await assert.rejects(run({fetchText:async()=>changed}),error=>error.failureKind!=='source_inventory_unavailable'&&/native vacancy publication/.test(error.message))
 }
})
test('an SVG link cannot replace the current HTML publisher canonical',async()=>{
 const doc=readNativeDocument(html,{sourceRanges:true})
 const links=doc.nodes(node=>node.tag==='link'&&(node.attrs.rel||'').split(/\s+/).some(value=>value.toLowerCase()==='canonical'))
 assert.equal(links.length,1)
 const link=links[0],tag=html.slice(link.sourceStart,link.sourceOpenEnd)
 const changed=(html.slice(0,link.sourceStart)+html.slice(link.sourceOpenEnd)).replace('</body>','<svg>'+tag+'</svg></body>')
 assert.notEqual(changed,html)
 await assert.rejects(run({fetchText:async()=>changed}),error=>error.failureKind!=='source_inventory_unavailable'&&/canonical/.test(error.message))
})
