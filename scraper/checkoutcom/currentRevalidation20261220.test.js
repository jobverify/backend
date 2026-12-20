import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
import {currentPublisher,currentCareerHandoff} from './currentPublisher20261121.js'
import {qualifyCurrentConsumer} from './currentConsumer20261121.js'
import {HOME,LISTING,PROXY,BOARD,FEED} from './currentConfiguredProjection20261121.js'

const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-acquisition-20261220.json.gz',import.meta.url)))),at=capture.at,provider=getScraperCatalog().find(p=>p.source==='checkoutcom'),sha=b=>createHash('sha256').update(b).digest('hex')
const bytes=p=>{const b=Buffer.from(p.bodyBase64,'base64');assert.equal(b.length,p.bytes);assert.equal(sha(b),p.sha256);return b},body=p=>bytes(p).toString('utf8'),html=url=>body(capture.packets.find(p=>p.url===url)),home=html(HOME),listing=html(LISTING)
const append=(html,content)=>{assert.equal(html.split('</body>').length,2);return html.replace('</body>',()=>content+'</body>')},held=fn=>assert.throws(fn,e=>e?.nativeContradiction===true&&e.failureKind==='parser_or_contract_error'),qualify=html=>qualifyCurrentConsumer(currentPublisher(html,LISTING,at),at,LISTING,PROXY)
function transport(change=({text})=>text){
 let reads=0
 return{get reads(){return reads},fetchImpl:async(url,init)=>{
  const index=reads++,p=capture.packets[index];assert.ok(p,'No additional public route authority');assert.equal(url,p.url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
  const text=body(p),changed=change({url,text,index,packet:p});return Object.defineProperties(new Response(changed,{status:p.status,statusText:p.statusText,headers:p.headers}),{url:{value:p.finalURL},redirected:{value:p.redirected}})
 }}
}
const run=options=>createCatalogScraper(provider).run({now:at,requestIntervalMs:0,...options})

test('Ten new genuine originals retain exact declared paths, bodies and actual pacing',()=>{
 assert.equal(capture.synthetic,false);assert.deepEqual(capture.packets.map(p=>p.url),[HOME,LISTING,PROXY,BOARD,FEED,HOME,LISTING,PROXY,BOARD,FEED]);assert.equal(capture.clocks.length,13)
 for(const [i,p]of capture.packets.entries()){assert.equal(p.status,200);assert.equal(p.finalURL,p.url);assert.equal(p.redirected,false);assert.equal(p.request.method,'GET');assert.equal(p.request.redirect,'manual');assert.equal(p.request.credentials,'omit');bytes(p);if(i)assert.ok(p.actualStartMonotonic-capture.packets[i-1].actualStartMonotonic>=1100)}
})
test('Current paired registered acquisition preserves all148 raw foreign records, criteria and unknown company scope',async()=>{
 const io=transport(),jobs=await run(io),audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs),observation=readSourceObservationEvidence(jobs,'checkoutcom'),assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(io.reads,10);assert.equal(jobs.length,0);assert.equal(audit.observations.length,2)
 for(const [phase,offset]of [[audit.observations[0],0],[audit.observations[1],5]]){
  const records=JSON.parse(body(capture.packets[offset+4])).jobs.filter(r=>r.isListed);assert.equal(phase.rows.length,148);assert.equal(records.length,148)
  for(const row of phase.rows){const original=records.find(r=>r.id===row.id);assert.deepEqual(row.originalRecord,original);assert.equal(row.criteria.originalHTML,original.descriptionHtml);assert.equal(row.criteria.originalPlain,original.descriptionPlain);assert.ok(row.countries.length>0);assert.equal(row.countries.includes('India'),false);assert.equal(row.countryInferred,false)}
 }
 assert.equal(audit.originalResponses.length,10);for(const [i,p]of audit.originalResponses.entries()){assert.equal(p.requestedUrl,capture.packets[i].url);assert.equal(p.bodyBase64,capture.packets[i].bodyBase64)}
 for(const field of ['sourceScopeComplete','sourceListingComplete','lifecycleCleanupAllowed','nativeProgramsExecuted','rendererOrUIActivationVerified','backendApplicationActivationVerified','applicationEndpointFetched','applicationsSubmitted'])assert.equal(audit[field],false)
 assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null);assert.equal(inventory.listingComplete,true);assert.equal(inventory.reportedTotal,null);assert.equal(inventory.indiaFacetCount,null);assert.equal(inventory.lifecycleCleanupAllowed,false);assert.equal(observation.observedRecordCount,148);assert.equal(observation.sourceScopeComplete,false)
 assert.equal(assessment.runnerOutcome.success,true);assert.equal(assessment.runnerOutcome.rawRecords,148);assert.equal(assessment.runnerOutcome.jobs,0);assert.equal(assessment.runnerOutcome.zeroJobEvidence,'fetched-zero');assert.deepEqual(assessment.cleanupOptions,{replaceExisting:false})
})
for(const index of [0,5])test('Genuine corporate current context and literal handoff phase '+index,()=>assert.equal(currentCareerHandoff(body(capture.packets[index]),at).listingURL,LISTING))
for(const index of [1,6])test('Genuine listing retains connected default producer and finite browser cohort phase '+index,()=>{const consumer=qualify(body(capture.packets[index]));assert.equal(consumer.proxyURL,PROXY);assert.equal(consumer.connected,true);assert.equal(consumer.defaultUnfiltered,true);assert.equal(consumer.templateConsumer.defaultRenderPageSize,12);assert.equal(consumer.templateConsumer.loadMorePreservesMembership,true);assert.equal(consumer.nativeProgramsExecuted,false)})
for(const [name,content]of[
 ['hidden classic','<div hidden><script>window.location="https://foreign.invalid/jobs"</script></div>'],
 ['stylesheet withdrawal','<style>a[href="/jobs"]{display:none!important}</style>'],
 ['additional import map','<script type="importmap">{"imports":{"jobs":"https://foreign.invalid/jobs.js"}}</script>'],
 ['foreign opaque raw title','<svg><title><script>window.location="https://foreign.invalid/jobs"</script></title></svg>'],
])test('Current genuine corporate whole context holds '+name,()=>held(()=>currentCareerHandoff(append(home,content),at)))
for(const [name,content]of[
 ['hidden classic','<div hidden><script>document.querySelector("[jobs-list]").textContent=""</script></div>'],
 ['hidden external','<script hidden src="https://foreign.invalid/jobs.js"></script>'],
 ['withdrawn list CSS','<style>[jobs-list]{display:none!important}</style>'],
 ['declarative shadow handler','<div><template shadowrootmode="open"><img src="/missing" onerror="document.title=\'foreign\'"></template></div>'],
 ['MathML integration handler','<math><annotation-xml encoding="text/html"><img hidden src="/missing" onerror="document.title=\'foreign\'"></annotation-xml></math>'],
])test('Current genuine listing whole context holds '+name,()=>held(()=>qualify(append(listing,content))))
for(const [name,content]of[
 ['ordinary HTML template','<template><script>document.title="inert"</script><img src="/missing" onerror="document.title=\'inert\'"></template>'],
 ['ordinary JSON','<script type="application/json">{"note":"inert data"}</script>'],
 ['ordinary noscript','<noscript><script>document.title="inert"</script></noscript>'],
])test('Current genuine listing preserves '+name,()=>assert.equal(qualify(append(listing,content)).connected,true))
test('Corporate ordinary HTML template remains inert',()=>assert.equal(currentCareerHandoff(append(home,'<template><script>document.title="inert"</script><style>a{display:none}</style></template>'),at).listingURL,LISTING))

for(const [name,change,expectedReads]of[
 ['closing membership removed',m=>{m.jobs.shift()},10],
 ['unknown explicit country',m=>{m.jobs[0].address.postalAddress.addressCountry='ZZ'},5],
 ['new India country cannot become foreign-zero',m=>{m.jobs[0].address.postalAddress.addressCountry='India'},5],
 ['written India worksite contradiction',m=>{m.jobs[0].location+=', India'},5],
 ['hidden complete criteria',m=>{m.jobs[0].descriptionHtml='<div hidden>'+m.jobs[0].descriptionHtml+'</div>'},5],
])test('Registered current native contract holds '+name,async()=>{
 let changed=0;const io=transport(({url,text,index})=>{if(url!==FEED||name==='closing membership removed'&&index!==9)return text;const model=JSON.parse(text);change(model);changed++;return JSON.stringify(model)})
 await assert.rejects(run(io),e=>e?.nativeContradiction===true&&e.failureKind==='parser_or_contract_error');assert.equal(changed,1);assert.equal(io.reads,expectedReads)
})
test('Registered closing corporate change holds before another listing request',async()=>{
 const io=transport(({index,text})=>index===5?append(text,'<script hidden>window.location="https://foreign.invalid/jobs"</script>'):text)
 await assert.rejects(run(io),e=>e?.nativeContradiction===true);assert.equal(io.reads,6)
})
test('Caller zero-cap has no current inventory or zero proof',async()=>{
 let reads=0;const jobs=await run({maxPages:0,fetchImpl:()=>{reads++;throw Error('No acquisition for caller zero cap')}}),inventory=readInventoryEvidence(jobs)
 assert.equal(reads,0);assert.equal(inventory.listingComplete,false);assert.equal(inventory.lifecycleCleanupAllowed,false);assert.equal(inventory.reportedTotal,null)
})
