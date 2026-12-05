import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {createNeysaScraper,extractJobListings,extractJobDetail,extractOfficialJobOpeningsUrl,hasOfficialCareersPageSignal,CAREERS_PAGE_URL,JOB_OPENINGS_URL} from './script.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const packets=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-native-20261129.json.gz',import.meta.url)))),sha=b=>createHash('sha256').update(b).digest('hex'),body=p=>Buffer.from(p.bodyBase64,'base64').toString('utf8'),board=body(packets.find(p=>p.url===JOB_OPENINGS_URL))
assert.equal(packets.length,40);for(const p of packets){assert.equal(p.status,200);assert.equal(sha(Buffer.from(p.bodyBase64,'base64')),p.bodySHA256)}
const listings=extractJobListings(board),byID=id=>listings.find(l=>l.jobId===id),packet=id=>packets.find(p=>p.url===JOB_OPENINGS_URL+'?job_id='+id),detail=id=>body(packet(id))
function replaceNode(html,node,value){assert.ok(node);return html.slice(0,node.sourceStart)+value+html.slice(node.sourceEnd??node.sourceOpenEnd)}
function headers(p){let h=new Headers();for(const line of Buffer.from(p.rawHeadersBase64,'base64').toString('latin1').split(/\r?\n/)){if(line.startsWith('HTTP/'))h=new Headers();else{const at=line.indexOf(':');if(at>0)h.append(line.slice(0,at),line.slice(at+1).trim())}}return h}
test('all genuine native cards retain their bare authored location without appending India or a fabricated requisition',()=>{
 assert.equal(listings.length,38);assert.equal(byID('51661').location,'Chennai');assert.equal(byID('64739').location,'Mumbai');assert.ok(listings.every(l=>l.requisitionId===null));assert.ok(listings.every(l=>l.sourceNativeCardHtml.includes('job-title')))
})
test('global market and company mentions of India cannot qualify a bare role workplace',()=>{
 const row=extractJobDetail(detail('51661'),byID('51661'));assert.equal(row.country,null);assert.equal(row.location,'Chennai (On-site)');assert.equal(row.remoteStatus,'On-site');assert.equal(row.sourceCountryScopeUnresolved,true);assert.equal(row.sourceDetailComplete,false);assert.equal(row.lifecycleCleanupAllowed,false);assert.ok(row.sourceNativeDetailsText.includes('India is seeing rapid growth'));assert.ok(row.jobDescription.includes('Threat Detection Engineer'));assert.ok(row.sourceNativeDescriptionHtml.length>4000)
})
test('only the genuine explicit role-labeled Mumbai India declaration reconciled to the same card supplies a country fact',()=>{
 const row=extractJobDetail(detail('64739'),byID('64739'));assert.equal(row.country,'India');assert.equal(row.sourceCountryScopeUnresolved,false);assert.equal(row.location,'Mumbai (On-site)');assert.deepEqual(row.sourceNativeDescriptionLocations,['Mumbai, India']);assert.equal(row.sourceLocationConflict,false);assert.equal(row.sourceScopeComplete,false);assert.equal(row.lifecycleCleanupAllowed,false)
})
test('a real role with New Delhi fields and Mumbai India criteria retains the disagreement and no country promotion',()=>{
 const row=extractJobDetail(detail('66077'),byID('66077'));assert.equal(row.country,null);assert.equal(row.sourceLocationConflict,true);assert.equal(row.sourceNativeDetailLocation,'New Delhi (On-site)');assert.deepEqual(row.sourceNativeDescriptionLocations,['Mumbai, Maharashtra, India']);assert.equal(row.sourceCountryScopeUnresolved,true)
})
test('a foreign role field cannot be overwritten by listing metadata or global India copy',()=>{
 const html=detail('51661'),doc=readNativeDocument(html,{sourceRanges:true}),node=doc.nodes(n=>doc.hasClass(n,'detail-item')&&/^Location\s/.test(doc.text(n)))[0],changed=replaceNode(html,node,'<div class="detail-item"><span class="label">Location</span><span class="value">London, United Kingdom</span></div>')
 const row=extractJobDetail(changed,byID('51661'));assert.equal(row.location,'London, United Kingdom');assert.equal(row.country,null);assert.equal(row.sourceLocationConflict,true)
})
test('an inert genuine explicit country line cannot lend country authority to surrounding marketing copy',()=>{
 const html=detail('64739'),doc=readNativeDocument(html,{sourceRanges:true}),node=doc.nodes(n=>n.tag==='p'&&/\bLocation:\s*Mumbai, India$/.test(doc.text(n)))[0];assert.ok(node);const changed=replaceNode(html,node,'<template>'+html.slice(node.sourceStart,node.sourceEnd)+'</template>')
 const row=extractJobDetail(changed,byID('64739'));assert.equal(row.country,null);assert.equal(row.sourceCountryScopeUnresolved,true)
})
test('a changed role title cannot borrow another card identity to qualify a country',()=>{
 const html=detail('64739'),doc=readNativeDocument(html,{sourceRanges:true}),node=doc.nodes(n=>n.tag==='h1'&&doc.hasClass(n,'job-title'))[0],changed=replaceNode(html,node,'<h1 class="job-title">Different native role</h1>')
 const row=extractJobDetail(changed,byID('64739'));assert.equal(row.country,null);assert.equal(row.sourceTitleConflict,true);assert.equal(row.sourceScopeComplete,false)
})
test('unreviewed JobPosting schema cannot override the current source country evidence',()=>{
 const html=detail('64739').replace('</head>','<script type="application/ld+json">{"@type":"JobPosting","title":"Different employer role","jobLocation":{"address":{"addressCountry":"US"}}}</script></head>'),row=extractJobDetail(html,byID('64739'))
 assert.equal(row.country,null);assert.equal(row.sourceNativeJobPostingSchemaUnreviewed,true);assert.equal(row.sourceCountryScopeUnresolved,true)
})
test('native application targets are retained while another Kula account cannot become the role apply URL',()=>{
 const row=extractJobDetail(detail('64739').replaceAll('https://careers.kula.ai/neysa/64739','https://careers.kula.ai/other/64739'),byID('64739'));assert.equal(row.applyUrl,null);assert.ok(row.sourceNativeApplyTargets.every(t=>t==='https://careers.kula.ai/other/64739'));assert.equal(row.sourceApplicationIdentityUnresolved,true)
})
test('inactive cards and duplicate publication identities cannot create a native inventory',()=>{
 const doc=readNativeDocument(board,{sourceRanges:true}),cards=doc.nodes(n=>n.tag==='div'&&doc.hasClass(n,'job-card')),first=cards[0];assert.equal(cards.length,38)
 const duplicate=board.slice(0,first.sourceEnd)+board.slice(first.sourceStart,first.sourceEnd)+board.slice(first.sourceEnd);assert.throws(()=>extractJobListings(duplicate),/duplicate.*identity/i)
 assert.equal(extractJobListings(board+board.slice(first.sourceStart,first.sourceEnd)).length,38)
 let changed=board;for(const c of [...cards].reverse())changed=changed.slice(0,c.sourceStart)+'<template>'+changed.slice(c.sourceStart,c.sourceEnd)+'</template>'+changed.slice(c.sourceEnd);assert.equal(extractJobListings(changed).length,0)
})
test('metadata-free capped observations retain the entire observed board count and unknown company totals',async()=>{
 const jobs=await createNeysaScraper({maxJobs:1}).run({fetchText:async url=>body(packets.find(p=>p.url===url))});assert.equal(jobs.length,1);assert.equal(jobs[0].country,null);const evidence=readInventoryEvidence(jobs);assert.equal(evidence.firstParty,false);assert.equal(evidence.listingComplete,false);assert.equal(evidence.reportedTotal,null);assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.equal(readSourceObservationEvidence(jobs,'neysa').observedRecordCount,38)
})
test('a missing native card workplace retains the role observation and cannot borrow detail country to reconcile the missing card fact',()=>{
 const doc=readNativeDocument(board,{sourceRanges:true}),card=doc.nodes(n=>n.tag==='div'&&doc.hasClass(n,'job-card')&&doc.nodes(a=>a.tag==='a'&&a.attrs.href===JOB_OPENINGS_URL+'?job_id=64739',n).length)[0],field=doc.nodes(n=>doc.hasClass(n,'locations'),card)[0]
 const changed=replaceNode(board,field,''),rows=extractJobListings(changed);assert.equal(rows.length,38);const listing=rows.find(l=>l.jobId==='64739');assert.equal(listing.location,null);assert.equal(extractJobDetail(detail('64739'),listing).country,null)
})
test('an explicit zero output cap retains38 observed vacancies without certifying company or India zero',async()=>{
 const calls=[],jobs=await createNeysaScraper({maxJobs:0}).run({fetchText:async url=>{calls.push(url);return body(packets.find(p=>p.url===url))}});assert.equal(jobs.length,0);assert.deepEqual(calls,[CAREERS_PAGE_URL,JOB_OPENINGS_URL]);assert.equal(readSourceObservationEvidence(jobs,'neysa').observedVacancyCount,38);assert.equal(readInventoryEvidence(jobs).reportedTotal,null);assert.equal(readInventoryEvidence(jobs).indiaFacetCount,null);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
test('only the active exact employer board anchor supplies recruitment delegation',()=>{
 const html=body(packets.find(p=>p.url===CAREERS_PAGE_URL)),doc=readNativeDocument(html,{sourceRanges:true}),anchors=doc.nodes(n=>n.tag==='a'&&doc.text(n)==='View Job Openings');assert.ok(anchors.length>0);let inert=html
 for(const a of [...anchors].reverse())inert=inert.slice(0,a.sourceStart)+'<template>'+inert.slice(a.sourceStart,a.sourceEnd)+'</template>'+inert.slice(a.sourceEnd)
 assert.equal(extractOfficialJobOpeningsUrl(inert),null);assert.equal(hasOfficialCareersPageSignal(inert),false)
 for(const suffix of['?country=India','#jobs']){let changed=html;for(const a of [...anchors].reverse())changed=changed.slice(0,a.sourceStart)+'<a href="'+JOB_OPENINGS_URL+suffix+'">View Job Openings</a>'+changed.slice(a.sourceEnd);assert.notEqual(changed,html);assert.equal(extractOfficialJobOpeningsUrl(changed),null)}
})
test('all forty genuine responses through actual catalog retain38 native observations and only one explicit nonconflicting country fact',async()=>{
 const calls=[],prior=globalThis.fetch;let audit
 const serve=async(url,init={})=>{const p=packets.find(p=>p.url===url);assert.ok(p,'Unexpected native route');assert.equal(init.method||'GET','GET');calls.push({url,init});const r=new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:headers(p)});Object.defineProperty(r,'url',{value:p.finalUrl});return r}
 globalThis.fetch=serve
 try{const jobs=await createCatalogScraper(getScraperCatalog().find(p=>p.source==='neysa')).run({softFailureRecovery:false,fetchImpl:(...args)=>serve(...args),requestIntervalMs:0,onAudit:a=>{audit=a}});assert.equal(calls.length,40);assert.equal(jobs.length,38);assert.deepEqual(jobs.filter(j=>j.country==='India').map(j=>j.jobId),['64739']);assert.equal(jobs.filter(j=>j.country==null).length,37);assert.ok(calls.every(c=>c.init.credentials==='omit'&&c.init.redirect==='manual'));assert.ok(jobs.every(j=>j.sourceDetailComplete===false&&j.lifecycleCleanupAllowed===false&&j.jobDescription.length>400&&j.applyUrl.startsWith('https://careers.kula.ai/neysa/')));assert.equal(audit.observedRecordCount,38);assert.equal(audit.qualifiedIndiaJobs,0);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true);const assessment=assessSoftFailureAcquisition(getScraperCatalog().find(p=>p.source==='neysa'),jobs);assert.equal(assessment.indiaJobs,1);assert.equal(assessment.eligibleJobs,1);assert.equal(assessment.runnerOutcome.partial,true);assert.equal(assessment.runnerOutcome.detailHealth.complete,false);assert.equal(assessment.cleanupOptions.replaceExisting,false)}finally{globalThis.fetch=prior}
})


test('the same city cannot reconcile a foreign country suffix in either native role location',()=>{
 const html=detail('64739'),doc=readNativeDocument(html,{sourceRanges:true})
 const field=doc.nodes(n=>doc.hasClass(n,'detail-item')&&/^Location\s/.test(doc.text(n)))[0]
 const changed=replaceNode(html,field,'<div class="detail-item"><span class="label">Location</span><span class="value">Mumbai, United States</span></div>')
 for(const row of [extractJobDetail(changed,byID('64739')),extractJobDetail(html,{...byID('64739'),sourceNativeListingLocation:'Mumbai, United States'})]){
  assert.equal(row.country,null);assert.equal(row.sourceCountryScopeUnresolved,true);assert.equal(row.sourceLocationConflict,true)
 }
})

test('audit observer throw and rejection cannot replace the exact caller cancellation',async()=>{
 for(const asyncObserver of [false,true]){
  const controller=new AbortController(),reason=new Error('caller cancellation during audit'),other=new Error('audit observer error')
  const observe=()=>{controller.abort(reason);throw other}
  await assert.rejects(createNeysaScraper({maxJobs:1}).run({fetchText:async url=>body(packets.find(p=>p.url===url)),signal:controller.signal,onAudit:asyncObserver?async()=>observe():observe}),error=>error===reason)
 }
})

test('a noncancelled audit observer error retains its identity',async()=>{
 const reason=new Error('noncancelled audit observer error')
 await assert.rejects(createNeysaScraper({maxJobs:1}).run({fetchText:async url=>body(packets.find(p=>p.url===url)),onAudit:async()=>{throw reason}}),error=>error===reason)
})
