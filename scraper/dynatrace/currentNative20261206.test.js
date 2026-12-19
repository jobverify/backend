import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(await readFile(new URL('./test-data/current-native-20261206.json.gz',import.meta.url))))
const SEARCH='https://www.dynatrace.com/api/coveo/search/'
const FIRST='https://www.dynatrace.com/careers/jobs/1433962300/'
const now=new Date('2026-12-06T00:00:00Z')
function replay(mutate=()=>{}){
 const packets=new Map(fixture.packets.map(packet=>[packet.url,packet])),calls=[],counts=new Map()
 const fetchImpl=async(url,options={})=>{
  const key=String(url)
  assert.ok(packets.has(key),'Unrecorded request: '+key)
  if(options.method==='POST'){
   assert.equal(key,SEARCH)
   assert.equal(options.body,fixture.packets.find(p=>p.url===SEARCH).requestBody)
  }
  const packet=structuredClone(packets.get(key)),number=(counts.get(key)||0)+1
  counts.set(key,number);calls.push(key);mutate(packet,key,number)
  const response=new Response(packet.body,{status:packet.status,headers:packet.headers})
  Object.defineProperty(response,'url',{value:key});return response
 }
 return {fetchImpl,fetchText:async url=>(await fetchImpl(url)).text(),calls}
}
const changeJSON=(packet,mutate)=>{const value=JSON.parse(packet.body);mutate(value);packet.body=JSON.stringify(value)}
function changePosting(packet,mutate){
 let changed=0
 packet.body=packet.body.replace(/(<script\b[^>]*type="application\/ld\+json"[^>]*>)([\s\S]*?)(<\/script>)/gi,(all,start,raw,end)=>{
  const value=JSON.parse(raw)
  if(value['@type']!=='JobPosting')return all
  mutate(value);changed++;return start+JSON.stringify(value)+end
 })
 assert.equal(changed,1)
}

test('the declared Coveo inventory recovers ten full India jobs from a zero-count shell',async()=>{
 const transport=replay(),jobs=await run({now,...transport})
 assert.equal(jobs.length,10)
 const first=jobs.find(job=>job.jobId==='5903')
 assert.equal(first.title,'Sr Data Engineer')
 assert.equal(first.country,'India')
 assert.match(first.description,/What will help you succeed/)
 assert.equal(first.postedDate,'2026-10-05T12:02:24.000Z')
 assert.equal(first.closingDate,undefined)
 assert.equal(jobs.nativeCollectionEvidence.reportedTotal,90)
 assert.equal(jobs.nativeCollectionEvidence.indiaFacetCount,10)
 assert.equal(jobs.nativeCollectionEvidence.observedInventoryComplete,true)
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,true)
 assert.equal(jobs.nativeCollectionEvidence.publicRoleLinksVerified,true)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(readInventoryEvidence(jobs)?.status,'complete-inventory')
 assert.equal(readInventoryEvidence(jobs)?.listingComplete,true)
 assert.deepEqual(jobs.nativeCollectionEvidence.remainingConditions,[])
 assert.equal(transport.calls.filter(url=>url===SEARCH).length,2)
 assert.ok(!transport.calls.some(url=>url.includes('/analytics/')))
})

test('an incomplete or duplicate search result cannot become complete inventory',async()=>{
 await assert.rejects(run({now,...replay((packet,key)=>{
  if(key===SEARCH)changeJSON(packet,data=>data.results.pop())
 })}),/count|inventory/i)
 await assert.rejects(run({now,...replay((packet,key)=>{
  if(key===SEARCH)changeJSON(packet,data=>data.results[1]=data.results[0])
 })}),/duplicate|identity/i)
})

test('country facet counts must agree with explicit native country fields',async()=>{
 await assert.rejects(run({now,...replay((packet,key)=>{
  if(key===SEARCH)changeJSON(packet,data=>delete data.results.find(row=>row.raw.job_id==='5903').raw.country)
 })}),/country/i)
})

test('an unqualified country label cannot be counted as foreign or prove zero India jobs',async()=>{
 await assert.rejects(run({now,...replay((packet,key)=>{
  if(key===SEARCH)changeJSON(packet,data=>{
   for(const row of data.results)row.raw.country=row.raw.country.map(country=>country==='India'?'Unspecified':country)
   const facet=data.facets.find(item=>item.field==='country')
   facet.values.find(item=>item.value==='India').value='Unspecified'
  })
 })}),/country/i)
})

test('a country change on the role page is held despite an India search facet',async()=>{
 const jobs=await run({now,...replay((packet,key)=>{
  if(key===FIRST){const changed=packet.body.replace(/>India<\/p>/g,'>Canada</p>');assert.notEqual(changed,packet.body);packet.body=changed}
 })})
 assert.equal(jobs.length,9)
 assert.ok(!jobs.some(job=>job.jobId==='5903'))
 assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(row=>row.id==='5903'&&/country/.test(row.reason)))
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('an explicit conflicting structured country cannot be ignored',async()=>{
 const jobs=await run({now,...replay((packet,key)=>{
  if(key===FIRST)changePosting(packet,posting=>posting.jobLocation=[{'@type':'Place',address:{'@type':'PostalAddress',addressLocality:'Bangalore',addressCountry:'Canada'}}])
 })})
 assert.equal(jobs.length,9)
 assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(row=>row.id==='5903'&&/country/.test(row.reason)))
})

test('JSON-LD cannot replace a missing active full-criteria container',async()=>{
 const jobs=await run({now,...replay((packet,key)=>{
  if(key===FIRST)packet.body=packet.body.replace(/(<div\b[^>]*class="[^"]*job-detail-text[^"]*")/,'$1 hidden')
 })})
 assert.equal(jobs.length,9)
 assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(row=>row.id==='5903'&&/criteria/.test(row.reason)))
})

test('wrong structured employer and identity are held',async()=>{
 for(const mutate of [post=>post.hiringOrganization.name='Another employer',post=>post.identifier.value='999999']){
  const jobs=await run({now,...replay((packet,key)=>{if(key===FIRST)changePosting(packet,mutate)})})
  assert.equal(jobs.length,9)
  assert.ok(!jobs.some(job=>job.jobId==='5903'))
 }
})

test('unknown posting dates and expired explicit closing dates are held',async()=>{
 for(const mutate of [post=>delete post.datePosted,post=>post.validThrough='2026-01-01T00:00:00Z']){
  const jobs=await run({now,...replay((packet,key)=>{if(key===FIRST)changePosting(packet,mutate)})})
  assert.equal(jobs.length,9)
  assert.ok(!jobs.some(job=>job.jobId==='5903'))
 }
})

test('changed or inert client declarations cannot authorize a native read',async()=>{
 await assert.rejects(run({now,...replay((packet,key)=>{
  if(key.includes('/_astro/JobOverview.'))packet.body+='\n// unreviewed change\n'
 })}),/client.*contract/i)
 await assert.rejects(run({now,...replay((packet,key)=>{
  if(key==='https://www.dynatrace.com/careers/jobs/')packet.body='<template>'+packet.body+'</template>'
 })}),/publisher|declaration/i)
})

test('the closing inventory must preserve current role membership',async()=>{
 await assert.rejects(run({now,...replay((packet,key,number)=>{
  if(key===SEARCH&&number===2)changeJSON(packet,data=>data.results[0].title='Changed role')
 })}),/changed|reconcil/i)
})

test('detail limits preserve partial inventory and cleanup holds',async()=>{
 const jobs=await run({now,...replay(),maxDetails:1})
 assert.equal(jobs.length,1)
 assert.equal(jobs.nativeCollectionEvidence.detailBoundReached,true)
 assert.equal(jobs.nativeCollectionEvidence.qualifiedInventoryComplete,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('HTTP failure and cancellation do not produce a verified zero',async()=>{
 await assert.rejects(run({now,...replay((packet,key)=>{if(key===SEARCH)packet.status=403})}),/403/)
 const controller=new AbortController();controller.abort(new Error('user cancellation'))
 const transport=replay()
 await assert.rejects(run({now,...transport,signal:controller.signal}),/cancellation/)
 assert.equal(transport.calls.length,0)
})

test('registered production entrypoint retains the qualified complete public inventory',async()=>{
 const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
 const original=globalThis.fetch,transport=replay();globalThis.fetch=transport.fetchImpl
 try{
  const jobs=await createCatalogScraper(getScraperCatalog().find(provider=>provider.source==='dynatrace')).run({now})
  assert.equal(jobs.length,10)
  assert.equal(jobs.nativeCollectionEvidence.reportedTotal,90)
  assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,true)
  assert.equal(readInventoryEvidence(jobs)?.listingComplete,true)
  assert.equal(jobs.emptyOnlyRecruitmentRecovery,undefined)
 }finally{globalThis.fetch=original}
})

test('only a complete reconciled native country census can prove no India jobs',async()=>{
 const jobs=await run({now,...replay((packet,key)=>{
  if(key===SEARCH)changeJSON(packet,data=>{
   data.results=data.results.filter(row=>!row.raw.country.includes('India'))
   data.totalCount=data.totalCountFiltered=data.results.length
   data.facets.find(facet=>facet.field==='country').values=data.facets.find(facet=>facet.field==='country').values.filter(value=>value.value!=='India')
  })
 })})
 assert.equal(jobs.length,0)
 assert.equal(jobs.nativeCollectionEvidence.reportedTotal,80)
 assert.equal(jobs.nativeCollectionEvidence.indiaFacetCount,0)
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,true)
 assert.equal(readInventoryEvidence(jobs)?.status,'verified-empty')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
})

test('an all-held India inventory stays unavailable rather than verified empty',async()=>{
 const jobs=await run({now,...replay((packet,key)=>{
  if(/\/careers\/jobs\/\d+\/$/.test(key))packet.body=packet.body.replace(/(<div\b[^>]*class="[^"]*job-detail-text[^"]*")/,'$1 hidden')
 })})
 assert.equal(jobs.length,0)
 assert.equal(jobs.nativeCollectionEvidence.indiaFacetCount,10)
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false)
 assert.equal(readInventoryEvidence(jobs)?.status,'coverage-gap')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
