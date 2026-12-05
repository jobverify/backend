import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {hasOfficialPrimesoftHomepageSignals,extractOfficialDarwinboxUrl,createPrimesoftEnterpriseScraper,OFFICIAL_SITE_URL,OFFICIAL_CAREERS_HANDOFF_URL} from './script.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence,readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const packet=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-publisher-20261129.json.gz',import.meta.url))))
const bytes=Buffer.from(packet.bodyBase64,'base64'),html=bytes.toString('utf8')
const doc=readNativeDocument(html,{sourceRanges:true})
const careers=doc.nodes(n=>n.tag==='a'&&doc.text(n)==='Careers')
assert.equal(careers.length,1)
const replaceAnchor=content=>html.slice(0,careers[0].sourceStart)+content+html.slice(careers[0].sourceEnd)
const legacy='<html><head><title>PrimeSoft, Agentic AI &amp; Enterprise Transformation</title></head><body><h1>PrimeSoft</h1><a href="'+OFFICIAL_CAREERS_HANDOFF_URL+'">Careers</a></body></html>'

test('whole genuine current publisher retains its body hash and active exact employer careers handoff',()=>{
 assert.equal(createHash('sha256').update(bytes).digest('hex'),packet.bodySHA256)
 assert.equal(extractOfficialDarwinboxUrl(html),OFFICIAL_CAREERS_HANDOFF_URL)
 assert.equal(hasOfficialPrimesoftHomepageSignals(html),true)
})

test('comments and inactive templates cannot provide recruitment delegation',()=>{
 for(const content of ['<!--'+html.slice(careers[0].sourceStart,careers[0].sourceEnd)+'-->','<template>'+html.slice(careers[0].sourceStart,careers[0].sourceEnd)+'</template>']){
  const changed=replaceAnchor(content)
  assert.equal(extractOfficialDarwinboxUrl(changed),null)
  assert.equal(hasOfficialPrimesoftHomepageSignals(changed),false)
 }
})

test('query, fragment, foreign tenant and script-handler targets cannot replace the exact native handoff',()=>{
 for(const target of [OFFICIAL_CAREERS_HANDOFF_URL+'?country=India',OFFICIAL_CAREERS_HANDOFF_URL+'#jobs',OFFICIAL_CAREERS_HANDOFF_URL.replace('primesoft.','other.')]){
  const changed=replaceAnchor('<a href="'+target+'">Careers</a>')
  assert.equal(extractOfficialDarwinboxUrl(changed),null)
  assert.equal(hasOfficialPrimesoftHomepageSignals(changed),false)
 }
 assert.equal(extractOfficialDarwinboxUrl(replaceAnchor('<a onclick="return false" href="'+OFFICIAL_CAREERS_HANDOFF_URL+'">Careers</a>')),null)
})

test('a conflicting active recruiting anchor remains ambiguous',()=>{
 const changed=html.replace('</body>','<a href="https://other.darwinbox.in/ms/candidatev2/main/careers/allJobs">Careers</a></body>')
 assert.equal(extractOfficialDarwinboxUrl(changed),null)
 assert.equal(hasOfficialPrimesoftHomepageSignals(changed),false)
})

test('base, refresh and duplicate titles cannot lend current publisher identity',()=>{
 for(const extra of ['<base href="https://other.example/">','<meta http-equiv="refresh" content="0;url=https://other.example/">','<title>Other publisher</title>']){
  assert.equal(hasOfficialPrimesoftHomepageSignals(html.replace('</head>',extra+'</head>')),false)
 }
})

test('current canonical, OG and organization identities must still bind to the exact publisher',()=>{
 for(const changed of [html.replace('rel="canonical" href="https://primesoft.net"','rel="canonical" href="https://other.example"'),html.replace('property="og:url" content="https://primesoft.net"','property="og:url" content="https://other.example"'),html.replace('PrimeSoft Solutions, Inc.','Other Legal Company')]){
  assert.notEqual(changed,html)
  assert.equal(hasOfficialPrimesoftHomepageSignals(changed),false)
 }
})

test('current publisher repairs only the gate before the unchanged injected delegate control',async()=>{
 const calls=[]
 const jobs=await createPrimesoftEnterpriseScraper({darwinboxScraper:{run:async()=>{calls.push('delegate');return []}}}).run({fetchText:async url=>{assert.equal(url,OFFICIAL_SITE_URL);calls.push(url);return html}})
 assert.equal(jobs.length,0)
 assert.deepEqual(calls,[OFFICIAL_SITE_URL,'delegate'])
})

test('a preaborted caller issues no publisher or delegate request',async()=>{
 const controller=new AbortController(),reason=new Error('caller already cancelled'),calls=[]
 controller.abort(reason)
 await assert.rejects(createPrimesoftEnterpriseScraper({darwinboxScraper:{run:async()=>{calls.push('delegate');return []}}}).run({signal:controller.signal,fetchText:async()=>{calls.push('publisher');return legacy}}),error=>error===reason)
 assert.deepEqual(calls,[])
})

test('cancellation after the publisher response suppresses delegation',async()=>{
 const controller=new AbortController(),reason=new Error('cancelled after publisher');let delegated=false
 await assert.rejects(createPrimesoftEnterpriseScraper({darwinboxScraper:{run:async()=>{delegated=true;return []}}}).run({signal:controller.signal,fetchText:async(_url,init)=>{assert.equal(init.signal,controller.signal);controller.abort(reason);return legacy}}),error=>error===reason)
 assert.equal(delegated,false)
})

test('delegate receives the caller signal and cannot return jobs after cancellation',async()=>{
 const controller=new AbortController(),reason=new Error('cancelled in delegate')
 await assert.rejects(createPrimesoftEnterpriseScraper({darwinboxScraper:{run:async options=>{assert.equal(options.signal,controller.signal);controller.abort(reason);return []}}}).run({signal:controller.signal,fetchText:async()=>legacy}),error=>error===reason)
})

test('publisher rejection after caller cancellation preserves the original reason',async()=>{
 for(const asynchronous of [false,true]){
  const controller=new AbortController(),reason=new Error('original publisher cancellation');let calls=0
  await assert.rejects(createPrimesoftEnterpriseScraper({darwinboxScraper:{run:async()=>{calls++;return []}}}).run({signal:controller.signal,fetchText:()=>{controller.abort(reason);if(asynchronous)return Promise.reject(new Error('publisher replacement'));throw new Error('publisher replacement')}}),error=>error===reason)
  assert.equal(calls,0)
 }
})

test('delegate rejection after caller cancellation preserves the original reason',async()=>{
 for(const asynchronous of [false,true]){
  const controller=new AbortController(),reason=new Error('original delegate cancellation')
  await assert.rejects(createPrimesoftEnterpriseScraper({darwinboxScraper:{run:()=>{controller.abort(reason);if(asynchronous)return Promise.reject(new Error('delegate replacement'));throw new Error('delegate replacement')}}}).run({signal:controller.signal,fetchText:async()=>html}),error=>error===reason)
 }
})

test('clock callbacks cannot resolve jobs or replace an existing caller cancellation',async()=>{
 for(const throws of [false,true]){
  const controller=new AbortController(),reason=new Error('original clock cancellation')
  const scraper=createPrimesoftEnterpriseScraper({darwinboxScraper:{run:async()=>[]},now:()=>{controller.abort(reason);if(throws)throw new Error('clock replacement');return '2026-11-29T00:00:00.000Z'}})
  await assert.rejects(scraper.run({signal:controller.signal,fetchText:async()=>html}),error=>error===reason)
 }
})

for(const empty of [false,true])test('an observed native channel '+(empty?'zero':'cohort')+' does not establish complete configured-employer scope',async()=>{
 const nativeRows=empty?[]:[{title:'Native role',jobId:'native-role',jobDescription:'Original native description',country:'India'}]
 attachInventoryEvidence(nativeRows,{status:empty?'verified-empty':'complete-inventory',surface:'https://primesoft.darwinbox.in/ms/candidateapi/job/alljobs?companyId=main',firstParty:true,listingComplete:true,pagesFetched:1,reportedTotal:nativeRows.length,indiaFacetCount:nativeRows.length,verifiedAt:'2026-11-29T00:00:00.000Z',reason:'authored native-channel control'})
 const jobs=await createPrimesoftEnterpriseScraper({darwinboxScraper:{run:async()=>nativeRows}}).run({fetchText:async()=>html})
 assert.equal(jobs.length,nativeRows.length)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 const evidence=readInventoryEvidence(jobs)
 assert.equal(evidence.status,'discovery-only');assert.equal(evidence.listingComplete,false);assert.equal(evidence.lifecycleCleanupAllowed,false)
 assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal,null);assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,null)
 if(!empty){assert.equal(jobs[0].jobDescription,nativeRows[0].jobDescription);assert.equal(jobs[0].country,'India')}
})

test('whole genuine current native listings and role models retain their country, criteria and evidence',async()=>{
 const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-native-20261129.json.gz',import.meta.url))))
 assert.equal(fixture.synthetic,false);assert.equal(fixture.packets.length,19)
 for(const p of fixture.packets){const body=Buffer.from(p.bodyBase64,'base64');assert.equal(createHash('sha256').update(body).digest('hex'),p.bodySHA256);assert.equal(body.length,p.bodyBytes)}
 const listingPackets=fixture.packets.filter(p=>p.method==='POST'),details=fixture.packets.filter(p=>p.url.includes('/ms/candidateapi/job/')&&p.method==='GET')
 const decode=p=>JSON.parse(Buffer.from(p.bodyBase64,'base64').toString('utf8'))
 assert.equal(listingPackets.length,2);assert.equal(details.length,14)
 let observedAudit
 const jobs=await createPrimesoftEnterpriseScraper().run({fetchText:async()=>html,fetchListingPage:async({page})=>decode(listingPackets[page-1]),fetchJobDetail:async({jobId})=>decode(details.find(p=>p.url.includes('/job/'+jobId+'?'))),onNativeAudit:async value=>{observedAudit=value}})
 assert.equal(jobs.length,14);assert.equal(jobs.filter(job=>job.sourceDetailComplete===true&&job.jobDescription).length,14)
 const audit=jobs.nativeCollectionEvidence
 assert.equal(audit.nativeListingReads.length,2);assert.equal(audit.nativeDetailReads.length,14)
 assert.deepEqual(audit.nativeListingReads.map(r=>r.payload),listingPackets.map(decode))
 assert.deepEqual(audit.nativeDetailReads.map(r=>r.payload),details.map(decode))
 assert.equal(audit.nativeChannelInventory.reportedTotal,14);assert.equal(audit.nativeChannelInventory.listingComplete,true)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.deepEqual(observedAudit,audit)
 observedAudit.reason='observer mutation'
 assert.notEqual(audit.reason,observedAudit.reason)
})

for(const asynchronous of [false,true])test('audit '+(asynchronous?'rejection':'throw')+' cannot replace an existing caller cancellation',async()=>{
 const controller=new AbortController(),reason=new Error('original audit cancellation')
 await assert.rejects(createPrimesoftEnterpriseScraper({darwinboxScraper:{run:async()=>[]}}).run({signal:controller.signal,fetchText:async()=>html,onNativeAudit:()=>{controller.abort(reason);if(asynchronous)return Promise.reject(new Error('observer replacement'));throw new Error('observer replacement')}}),error=>error===reason)
})

test('noncancelled audit rejection preserves the exact observer error',async()=>{
 const reason=new Error('original noncancelled observer failure')
 await assert.rejects(createPrimesoftEnterpriseScraper({darwinboxScraper:{run:async()=>[]}}).run({fetchText:async()=>html,onNativeAudit:async()=>{throw reason}}),error=>error===reason)
})

test('clock cancellation prevents any later observer action',async()=>{
 const controller=new AbortController(),reason=new Error('cancel at clock');let observations=0
 const scraper=createPrimesoftEnterpriseScraper({now:()=>{controller.abort(reason);return '2026-11-29T00:00:00.000Z'},darwinboxScraper:{run:async()=>[]}})
 await assert.rejects(scraper.run({signal:controller.signal,fetchText:async()=>html,onNativeAudit:()=>{observations++}}),error=>error===reason)
 assert.equal(observations,0)
})

test('a cancelled delegate cannot start any later native listing or detail read',async()=>{
 for(const option of ['fetchListingPage','fetchJobDetail']){
  const controller=new AbortController(),reason=new Error('cancel before native read');let reads=0
  const scraper=createPrimesoftEnterpriseScraper({darwinboxScraper:{run:async options=>{controller.abort(reason);await options[option]({page:1,companyId:'main',jobId:'native-id'});return []}}})
  await assert.rejects(scraper.run({signal:controller.signal,fetchText:async()=>html,[option]:async()=>{reads++;return {data:[]}}}),error=>error===reason)
  assert.equal(reads,0)
 }
})

test('option and native fallback accessors cannot hide cancellation or start delegation',async()=>{
 for(const stage of ['option','native-fallback']){
  const controller=new AbortController(),reason=new Error('cancel in accessor');let reads=0,calls=0
  const options={signal:controller.signal,fetchText:async()=>{reads++;return html}},delegate={run:async()=>{calls++;return []}}
  if(stage==='option')Object.defineProperty(options,'onNativeAudit',{get(){controller.abort(reason);throw new Error('accessor replacement')}})
  else Object.defineProperty(delegate,'fetchListingPageFromApi',{get(){controller.abort(reason);return async()=>({data:[]})}})
  await assert.rejects(createPrimesoftEnterpriseScraper({darwinboxScraper:delegate}).run(options),error=>error===reason)
  assert.equal(calls,0);assert.equal(reads,stage==='option'?0:1)
 }
})

test('fallback native methods retain the delegate receiver and explicit read callbacks keep their receiver',async()=>{
 let reads=0
 const delegate={
  fetchListingPageFromApi:async function(){assert.equal(this,delegate);reads++;return {data:[]}},
  fetchJobDetailFromApi:async function(){assert.equal(this,delegate);reads++;return {message:{job:[]}}},
  run:async function(options){assert.equal(this,delegate);await options.fetchListingPage({page:1,companyId:'main'});await options.fetchJobDetail({jobId:'native-id',companyId:'main'});return []},
 }
 const scraper=createPrimesoftEnterpriseScraper({darwinboxScraper:delegate})
 await scraper.run({fetchText:async()=>html})
 assert.equal(reads,2)
 const explicit=async function(){assert.equal(this,undefined);reads++;return {data:[]}}
 await scraper.run({fetchText:async()=>html,fetchListingPage:explicit,fetchJobDetail:explicit})
 assert.equal(reads,4)
})
