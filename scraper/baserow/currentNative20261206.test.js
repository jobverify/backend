import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(await readFile(new URL('./fixtures/current-native-20261206.json.gz',import.meta.url))))
const LIST='https://baserow.io/jobs',DETAIL=LIST+'/product-specialist-baserow',CLIENT='https://baserow.io/_nuxt/C5lzQxro.js'
const byURL=new Map(fixture.packets.map(packet=>[packet.url,packet]))
const statePattern=/(<script\b[^>]*\bid="__NUXT_DATA__"[^>]*>)([\s\S]*?)(<\/script>)/
function changeState(html,change){return html.replace(statePattern,(_,open,body,close)=>{const values=JSON.parse(body);change(values);return open+JSON.stringify(values).replaceAll('<','\\u003C')+close})}
function transport(change=(body)=>body,additional=[]){
 const calls=[]
 const responses=new Map([...byURL,...additional])
 const fetchImpl=async(url,options={})=>{
  assert.equal(options.method||'GET','GET');assert.ok(responses.has(url),'undeclared request '+url)
  calls.push(url)
  const packet=responses.get(url),value=change(packet.body,url,calls.filter(item=>item===url).length),body=typeof value==='string'?value:value.body,status=typeof value==='string'?200:value.status
  const response=new Response(body,{status,headers:{'content-type':'text/html'}});Object.defineProperty(response,'url',{value:url});return response
 }
 return {calls,fetchImpl}
}
async function invoke(io,options={}){
 const old=globalThis.fetch;globalThis.fetch=io.fetchImpl
 try{return await run({fetchImpl:io.fetchImpl,sourceTimeoutMs:5000,...options})}finally{globalThis.fetch=old}
}
const india=body=>body.replaceAll('Remote — Europe','Remote — India').replaceAll('You are based in Europe.','You are based in India.')

test('current full native array and mandatory Europe residence prove zero India jobs',async()=>{
 const io=transport(),jobs=await invoke(io),audit=jobs.nativeCollectionEvidence
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs)?.status,'verified-empty')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(audit.nativeInventoryCount,1);assert.equal(audit.indiaRecords,0);assert.equal(audit.foreignRecords,1)
 assert.equal(audit.sourceScopeComplete,true);assert.deepEqual(audit.heldRecords,[])
 assert.equal(audit.foreignCountryEvidence[0].requiredResidence,'Europe')
 assert.deepEqual(io.calls,[LIST,CLIENT,DETAIL,LIST])
})

test('explicit India residence yields the complete native criteria without fabricated dates',async()=>{
 const io=transport(india),jobs=await invoke(io)
 assert.equal(jobs.length,1);assert.equal(jobs[0].country,'India');assert.equal(jobs[0].jobId,'1023')
 assert.ok(jobs[0].jobDescription.includes('You are based in India.'))
 assert.ok(jobs[0].jobDescription.includes('Fluent in English and German.'))
 assert.equal(jobs[0].postingDate,null);assert.equal(jobs[0].closingDate,null)
 assert.equal(jobs[0].sourcePageFirstPublishedAt,'2025-12-11T12:11:36.299272Z')
 assert.equal(jobs[0].city,null);assert.equal(jobs[0].sourceDetailComplete,true)
 assert.equal(readInventoryEvidence(jobs)?.status,'complete-inventory')
})

test('Europe label and timezone preference alone cannot exclude an unknown residence',async()=>{
 const io=transport(body=>body.replaceAll('You are based in Europe.','You choose your preferred location.')),jobs=await invoke(io)
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs)?.status,'coverage-gap')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(jobs.nativeCollectionEvidence.indiaRecords,null)
 assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,1)
})

test('an India role with missing required criteria stays held',async()=>{
 const io=transport((body,url)=>url===DETAIL?india(body).replaceAll('Who you are / What we’re looking for:','Benefits:'):india(body)),jobs=await invoke(io)
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs)?.status,'coverage-gap')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('inert rendered listing cannot certify the serialized inventory',async()=>{
 const io=transport((body,url)=>url===LIST?body.replace('class="job-listing__jobs"','hidden class="job-listing__jobs"'):body)
 await assert.rejects(invoke(io),/active|rendered|listing/i)
})

test('an inert Nuxt payload cannot qualify native data',async()=>{
 const io=transport((body,url)=>url===LIST?body.replace(statePattern,'<template>$1$2$3</template>'):body)
 await assert.rejects(invoke(io),/Nuxt|payload|native data/i)
})

test('native array duplicates cannot disappear in role deduplication',async()=>{
 const io=transport((body,url)=>url===LIST?changeState(body,values=>values[values[4].jobs].push(values[values[4].jobs][0])):body)
 await assert.rejects(invoke(io),/duplicate|listing/i)
})

test('a mismatched rendered title is held instead of counted as a foreign exclusion',async()=>{
 const io=transport((body,url)=>url===DETAIL?body.replace('class="saas-blog-post__title"><!--[-->Product Specialist - Baserow','class="saas-blog-post__title"><!--[-->Other role'):body),jobs=await invoke(io)
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs)?.status,'coverage-gap')
 assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,1)
})

test('a wrong native detail slug cannot qualify the requested role',async()=>{
 const io=transport((body,url)=>url===DETAIL?changeState(body,values=>{const meta=values[values[4].meta];values[meta.slug]='other-role'}):body),jobs=await invoke(io)
 assert.equal(readInventoryEvidence(jobs)?.status,'coverage-gap')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('unreviewed renderer changes stop before native details',async()=>{
 const io=transport((body,url)=>url===CLIENT?body+'\n':body)
 await assert.rejects(invoke(io),/renderer|client/i);assert.deepEqual(io.calls,[LIST,CLIENT])
})

test('the reviewed renderer must be declared by the current page',async()=>{
 const io=transport((body,url)=>url===LIST?body.replaceAll('/_nuxt/C5lzQxro.js','/_nuxt/unreviewed.js'):body)
 await assert.rejects(invoke(io),/declared|renderer|client/i);assert.deepEqual(io.calls,[LIST])
})

test('closing membership changes invalidate an otherwise complete zero',async()=>{
 const io=transport((body,url,count)=>url===LIST&&count===2?body.replaceAll('Product Specialist - Baserow','New Product Specialist - Baserow'):body)
 await assert.rejects(invoke(io),/closing|inventory changed/i)
})

test('a newly declared pagination control prevents complete inventory certification',async()=>{
 const io=transport((body,url)=>url===LIST?body.replace('class="job-listing__jobs">','class="job-listing__jobs"><button>Load more jobs</button>'):body)
 await assert.rejects(invoke(io),/pagination|control|listing/i)
})

test('detail HTTP access denial preserves status and prevents closing requests',async()=>{
 for(const status of [403,429]){
  const io=transport((body,url)=>url===DETAIL?{body:'denied',status}:body)
  await assert.rejects(invoke(io),error=>error.status===status&&error.abortRetries===true)
  assert.equal(io.calls.at(-1),DETAIL);assert.equal(io.calls.filter(url=>url===LIST).length,1)
 }
})

test('request bounds and cancellation cannot return a certified zero',async()=>{
 const io=transport()
 await assert.rejects(invoke(io,{maxRequests:2}),/bound/i)
 assert.equal(io.calls.length,2)
 const stopped=transport(),controller=new AbortController();controller.abort()
 await assert.rejects(invoke(stopped,{signal:controller.signal}));assert.equal(stopped.calls.length,0)
})

test('an unrendered second India row cannot be omitted from inventory reconciliation',async()=>{
 const changedListing=changeState(byURL.get(LIST).body,values=>{
  const rows=values[values[4].jobs],row=structuredClone(values[rows[0]])
  row.name=values.push('Second Baserow role')-1;row.path=values.push('/jobs/second-role')-1;row.location=values.push('Remote — India')-1
  rows.push(values.push(row)-1)
 })
 // The native row is intentionally not rendered: reconciliation must detect
 // the missing public card before any foreign-only zero is certified.
 const io=transport((body,url)=>url===LIST?changedListing:body)
 await assert.rejects(invoke(io),/rendered|listing|membership/i)
})

test('a second fully rendered India role is extracted after a foreign first role',async()=>{
 const second=LIST+'/second-role'
 const currentListing=byURL.get(LIST).body
 const changed=changeState(currentListing,values=>{
  const rows=values[values[4].jobs],row=structuredClone(values[rows[0]])
  row.name=values.push('Second Baserow role')-1;row.path=values.push('/jobs/second-role')-1;row.location=values.push('Remote — India')-1
  rows.push(values.push(row)-1)
 })
 const card=(name,path,location)=>`<div class="job-listing__job"><a class="job-listing__job-title-link" href="${path}">${name}</a><div class="job-listing__job-info"><strong>${location}</strong></div><a href="${path}">Apply</a></div>`
 const list=`<html><head><title>Baserow</title><link rel="canonical" href="${LIST}"><link rel="modulepreload" as="script" href="${CLIENT}"></head><body><div class="jobs-listing"><h1>Jobs</h1><div class="job-listing__jobs">${card('Product Specialist - Baserow','/jobs/product-specialist-baserow','Remote — Europe')}${card('Second Baserow role','/jobs/second-role','Remote — India')}</div></div>${changed.match(statePattern)[0]}</body></html>`
 const detail=changeState(india(byURL.get(DETAIL).body).replaceAll('Product Specialist - Baserow','Second Baserow role').replaceAll('/jobs/product-specialist-baserow','/jobs/second-role'),values=>{
  const page=values[4],meta=values[page.meta],data=values[3],root=values[1]
  values[page.id]=1024;values[meta.slug]='second-role';values[root.path]='/jobs/second-role'
  const old=Object.keys(data)[0];if(old!=='cms-page-/jobs/second-role'){data['cms-page-/jobs/second-role']=data[old];delete data[old]}
 })
 const io=transport((body,url)=>url===LIST?list:body,[[second,{body:detail}]])
 const jobs=await invoke(io)
 assert.equal(jobs.length,1);assert.equal(jobs[0].jobId,'1024');assert.equal(jobs[0].title,'Second Baserow role')
 assert.equal(jobs.nativeCollectionEvidence.nativeInventoryCount,2);assert.equal(jobs.nativeCollectionEvidence.foreignRecords,1)
 assert.equal(readInventoryEvidence(jobs)?.status,'complete-inventory')
 assert.deepEqual(io.calls,[LIST,CLIENT,DETAIL,second,LIST])
 const limited=transport((body,url)=>url===LIST?list:body,[[second,{body:detail}]])
 await assert.rejects(invoke(limited,{maxDetails:1}),/detail bound/i);assert.deepEqual(limited.calls,[LIST])
})

test('a second required-criteria heading cannot hide a conflicting residence',async()=>{
 const io=transport((body,url)=>url===DETAIL?changeState(body.replaceAll('Why Baserow / What we offer:','Who you are / What we’re looking for:'),values=>{const ref=values[4].content;values[ref]=values[ref].replaceAll('Why Baserow / What we offer:','Who you are / What we’re looking for:')}):body),jobs=await invoke(io)
 assert.equal(readInventoryEvidence(jobs)?.status,'coverage-gap')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('an additional recruitment handoff outside the native array prevents complete scope',async()=>{
 const io=transport((body,url)=>url===LIST?body.replace('</body>','<a href="https://other.example/careers">Other job openings</a></body>'):body)
 await assert.rejects(invoke(io),/handoff|scope/i)
})
