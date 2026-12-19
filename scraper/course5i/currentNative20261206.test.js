import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(await readFile(new URL('./test-data/current-native-20261206.json.gz',import.meta.url))))
const PUBLISHER='https://www.c5i.ai/careers/',TERMS='https://www.c5i.ai/terms-of-use/',AJAX='https://www.c5i.ai/wp-admin/admin-ajax.php'
const FIRST='https://www.c5i.ai/career-apply/?job-id=1092',now=new Date('2026-12-06T00:00:00Z')
function replay(mutate=()=>{}){
 const keyOf=(url,city)=>url+(city?'#'+city:'')
 const packets=new Map(fixture.packets.map(packet=>[keyOf(packet.url,packet.requestBody?.city),packet])),calls=[],counts=new Map()
 const fetchImpl=async(url,options={})=>{
  const city=options.body instanceof FormData?options.body.get('city'):undefined,key=keyOf(String(url),city)
  assert.ok(packets.has(key),'Unrecorded native read: '+key)
  const packet=structuredClone(packets.get(key)),number=(counts.get(key)||0)+1
  if(options.method==='POST'){
   assert.equal(String(url),AJAX)
   assert.deepEqual(Object.fromEntries(options.body),packet.requestBody)
  }
  counts.set(key,number);calls.push({url:String(url),city,method:options.method||'GET'});mutate(packet,String(url),city,number)
  const response=new Response(packet.body,{status:packet.status,headers:packet.headers})
  Object.defineProperty(response,'url',{value:String(url)});return response
 }
 return {fetchImpl,fetchText:async url=>(await fetchImpl(url)).text(),calls}
}
const changeJSON=(packet,mutate)=>{const value=JSON.parse(packet.body);mutate(value);packet.body=JSON.stringify(value)}
function hideDescription(packet){
 const replacement=packet.body.replace('class="job-description card p-4"','class="job-description card p-4" hidden')
 assert.notEqual(replacement,packet.body);packet.body=replacement
}

test('the declared city inventory returns nine full India roles and holds the actual empty description',async()=>{
 const transport=replay(),jobs=await run({now,...transport})
 assert.equal(jobs.length,9)
 const first=jobs.find(job=>job.jobId==='1092')
 assert.equal(first.title,'Senior Data Scientist')
 assert.equal(first.country,'India')
 assert.match(first.description,/Must-Have Skills & Experience/)
 assert.equal(first.jobUrl,FIRST)
 assert.equal(first.sourceCreatedDate,new Date(1796102124037).toISOString())
 assert.equal(first.sourceApprovedDate,new Date(1796110039999).toISOString())
 assert.equal(first.postedDate,undefined)
 assert.equal(first.closingDate,undefined)
 assert.equal(jobs.nativeCollectionEvidence.observedRecords,11)
 assert.equal(jobs.nativeCollectionEvidence.indiaRecords,10)
 assert.equal(jobs.nativeCollectionEvidence.observedInventoryComplete,true)
 assert.deepEqual(jobs.nativeCollectionEvidence.heldRecords.map(row=>row.id),['1053'])
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(readInventoryEvidence(jobs)?.status,'discovery-only')
 assert.equal(transport.calls.filter(call=>call.method==='POST').length,4)
 assert.ok(transport.calls.every(call=>call.method!=='POST'||call.url===AJAX))
})

test('current legal alias evidence is required independently of C5i branding',async()=>{
 await assert.rejects(run({now,...replay((packet,url)=>{
  if(url===TERMS)packet.body=packet.body.replaceAll('Course5 Intelligence','Unrelated Company')
 })}),/identity|alias|employer/i)
})

test('the active exact client is required before issuing native POST reads',async()=>{
 const transport=replay((packet,url)=>{
  if(url===PUBLISHER)packet.body=packet.body.replace("form.append('action', 'c5i_jobs_by_city')","form.append('action', 'unreviewed_action')")
 })
 await assert.rejects(run({now,...transport}),/client|contract/i)
 assert.equal(transport.calls.some(call=>call.method==='POST'),false)
})

test('inert native declarations and unqualified country mappings cannot authorize inventory',async()=>{
 for(const mutation of [
  html=>html.replace('function fetchCity(city)', 'function changedCity(city)'),
  html=>html.replace('data-country="india"','data-country="unqualified"'),
  html=>html.replace('<div class="country-block" data-country="india"','<div hidden class="country-block" data-country="india"'),
 ])await assert.rejects(run({now,...replay((packet,url)=>{if(url===PUBLISHER)packet.body=mutation(packet.body)})}),/client|contract|country|configuration/i)
})

test('the controller activation of country blocks does not activate nested inert city declarations',async()=>{
 for(const wrap of [button=>'<template>'+button+'</template>',button=>'<div hidden>'+button+'</div>',button=>'<div style="display:none">'+button+'</div>']){
  const transport=replay((packet,url)=>{
   if(url===PUBLISHER){
    const changed=packet.body.replace(/<button\b[^>]*data-city="Bengaluru"[^>]*>[\s\S]*?<\/button>/,wrap)
    assert.ok(changed!==packet.body,'The retained city tab must be altered');packet.body=changed
   }
  })
  await assert.rejects(run({now,...transport}),/city|configuration/i)
  assert.equal(transport.calls.some(call=>call.method==='POST'),false)
 }
})

test('missing native arrays, duplicate identifiers and non-reconciling counts remain failures',async()=>{
 for(const mutation of [
  data=>delete data.data.data.careersJobsList,
  data=>{data.data.data.careersJobsList[1]=data.data.data.careersJobsList[0]},
  data=>data.data.data.count++,
 ])await assert.rejects(run({now,...replay((packet,url,city)=>{if(city==='Bengaluru')changeJSON(packet,mutation)})}),/inventory|count|duplicate|array/i)
})

test('the city filter cannot override conflicting role office metadata',async()=>{
 const jobs=await run({now,...replay((packet,url,city)=>{
  if(city==='Bengaluru')changeJSON(packet,data=>{data.data.data.careersJobsList[0].officeLocationNames=['New Jersey']})
 })})
 assert.equal(jobs.length,8)
 assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(row=>row.id==='1092'&&/country|office/i.test(row.reason)))
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('visible title, employer and requisition identity must match the native role',async()=>{
 for(const mutation of [
  html=>html.replace('<h2>Senior Data Scientist</h2>','<h2>Different Role</h2>'),
  html=>html.replace('Hiring Now at<span style="color: #8000ff;"> C5i</span>','Hiring Now at Another Company'),
  html=>html.replace('name="requisitionId" value="1092"','name="requisitionId" value="9999"'),
 ]){
  const jobs=await run({now,...replay((packet,url)=>{if(url===FIRST){const changed=mutation(packet.body);assert.ok(changed!==packet.body,'The retained role identity must be altered');packet.body=changed}})})
  assert.equal(jobs.length,8)
  assert.ok(!jobs.some(job=>job.jobId==='1092'))
 }
})

test('inactive full criteria cannot be replaced with global page or application copy',async()=>{
 const jobs=await run({now,...replay((packet,url)=>{if(url===FIRST)hideDescription(packet)})})
 assert.equal(jobs.length,8)
 assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(row=>row.id==='1092'&&/criteria|description/i.test(row.reason)))
})

test('a missing required-skills section is held even when the overview is long',async()=>{
 const jobs=await run({now,...replay((packet,url)=>{
  if(url===FIRST)packet.body=packet.body.replace('Must-Have Skills &amp; Experience','Unqualified section').replace('Must-Have Skills & Experience','Unqualified section')
 })})
 assert.equal(jobs.length,8)
})

test('an explicit detail location conflict is held',async()=>{
 const jobs=await run({now,...replay((packet,url)=>{
  if(url===FIRST){
   const changed=packet.body.replace(/(<div\b[^>]*class="job-description card p-4"[^>]*>)/,'$1<p>Location: United States</p>')
   assert.ok(changed!==packet.body,'The retained description must gain an explicit location');packet.body=changed
  }
 })})
 assert.equal(jobs.length,8)
 assert.ok(jobs.nativeCollectionEvidence.heldRecords.some(row=>row.id==='1092'&&/country|location/i.test(row.reason)))
})

test('invalid source creation dates do not become invented posting dates',async()=>{
 const jobs=await run({now,...replay((packet,url,city)=>{
  if(city==='Bengaluru')changeJSON(packet,data=>{data.data.data.careersJobsList[0].createdDate=now.getTime()+86400000})
 })})
 assert.equal(jobs.length,8)
 assert.ok(jobs.every(job=>job.postedDate===undefined))
})

test('native next-page indicators preserve qualified roles with a concrete coverage hold',async()=>{
 const jobs=await run({now,...replay((packet,url,city)=>{
  if(city==='Bengaluru')changeJSON(packet,data=>{data.data.data.hasNext=true;data.data.data.offsetToken='native-next-token'})
 })})
 assert.equal(jobs.length,9)
 assert.equal(jobs.nativeCollectionEvidence.observedInventoryComplete,false)
 assert.ok(jobs.nativeCollectionEvidence.remainingConditions.some(reason=>/pagination|next-page/.test(reason)))
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('the closing inventory must reconcile native membership and configuration',async()=>{
 await assert.rejects(run({now,...replay((packet,url,city,number)=>{
  if(city==='Bengaluru'&&number===2)changeJSON(packet,data=>{data.data.data.careersJobsList.pop();data.data.data.count--})
 })}),/closing|changed|membership/i)
})

test('detail bounds preserve the unvisited inventory and cleanup hold',async()=>{
 const jobs=await run({now,maxDetails:1,...replay()})
 assert.equal(jobs.length,1)
 assert.equal(jobs.nativeCollectionEvidence.detailsRead,1)
 assert.equal(jobs.nativeCollectionEvidence.heldRecords.length,9)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('all-held India records remain unavailable rather than verified empty',async()=>{
 const jobs=await run({now,...replay((packet,url)=>{if(url.includes('/career-apply/'))hideDescription(packet)})})
 assert.equal(jobs.length,0)
 assert.equal(jobs.nativeCollectionEvidence.indiaRecords,10)
 assert.equal(readInventoryEvidence(jobs)?.status,'coverage-gap')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('only explicit complete native India arrays can establish a verified zero',async()=>{
 const jobs=await run({now,...replay((packet,url,city)=>{
  if(city==='Bengaluru')changeJSON(packet,data=>{data.data.data.careersJobsList=[];data.data.data.count=0})
 })})
 assert.equal(jobs.length,0)
 assert.equal(jobs.nativeCollectionEvidence.indiaRecords,0)
 assert.equal(jobs.nativeCollectionEvidence.observedRecords,1)
 assert.equal(readInventoryEvidence(jobs)?.status,'verified-empty')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
})

test('HTTP failure and cancellation cannot produce a verified zero',async()=>{
 await assert.rejects(run({now,...replay((packet,url)=>{if(url===PUBLISHER)packet.status=403})}),/403|HTTP/i)
 const transport=replay(),controller=new AbortController();controller.abort()
 await assert.rejects(run({now,...transport,signal:controller.signal}),/abort/i)
 assert.equal(transport.calls.length,0)
})

test('the registered adapter preserves real jobs and the remaining native record hold',async()=>{
 const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
 const provider=getScraperCatalog().find(row=>row.source==='course5i'),original=globalThis.fetch
 globalThis.fetch=replay().fetchImpl
 try{
  const jobs=await createCatalogScraper(provider).run({now})
  assert.equal(jobs.length,9)
  assert.deepEqual(jobs.nativeCollectionEvidence.heldRecords.map(row=>row.id),['1053'])
  assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 }finally{globalThis.fetch=original}
})
