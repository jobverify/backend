import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-facets-full-20261219.json.gz',import.meta.url)))),BOARD='https://wellfound.com/company/swym/jobs',DETAIL='https://wellfound.com/jobs/5206335-founder-s-office-product'
const editState=(html,edit)=>{const node=readNativeDocument(html).nodes(n=>n.attrs.id==='__NEXT_DATA__')[0],data=JSON.parse(node.raw);edit(data.props.pageProps.apolloState.data);return html.replace(node.raw,JSON.stringify(data).replaceAll('<','\\u003c'))}
async function replay(edit=(_u,b)=>b,extra={}){let reads=0;const jobs=await createCatalogScraper(getScraperCatalog().find(p=>p.source==='swym')).run({now:()=>fixture.startedAt,requestIntervalMs:0,...extra,fetchImpl:async(url,init)=>{
 // Independent original opening/closing packets, consumed once in global order.
 const packet=fixture.packets[reads++];assert.ok(packet,'No uncaptured read');assert.equal(url,packet.requestedUrl);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');const original=Buffer.from(packet.bodyBase64,'base64').toString('utf8'),body=edit(url,original,reads)
 return Object.defineProperties(new Response(body,{status:packet.status,headers:packet.headers}),{url:{value:packet.url},redirected:{value:packet.redirected}})
}});return{jobs,reads}}
test('current complete cohort retains every independently acquired original digest',()=>{assert.equal(fixture.packets.length,12);for(const p of fixture.packets){const bytes=Buffer.from(p.bodyBase64,'base64');assert.equal(bytes.length,p.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),p.sha256)}})
test('registered Swym current positive native facet census preserves the full explicit India role and both declared aliases',async()=>{
 const {jobs,reads}=await replay();assert.equal(reads,12);assert.equal(jobs.length,1);const job=jobs[0],audit=jobs.nativeCollectionEvidence
 assert.equal(job.jobId,'5206335');assert.equal(job.title,'Founder’s Office - Product');assert.equal(job.country,'India');assert.equal(job.sourceUrl,DETAIL);assert.equal(job.sourceDetailComplete,true);assert.ok(job.jobDescription.includes('Round 6 - HR Call'));assert.equal(job.originalNativeJobPosting.description,job.sourceNativeCriteria.description);assert.equal(job.postingDate,'2026-12-04T12:38:41Z')
 assert.equal(audit.openingBoard.nativeCountFacets.roles[0].name,'Product');assert.equal(audit.openingBoard.nativeCountFacets.acceptedRemoteLocations[0].name,'India');assert.equal(audit.openingBoard.nativeCompanyBacklink.chain.length,2);assert.equal(audit.configuredBoardCurrentJobs,1);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.applicationsSubmitted,false);assert.equal(readInventoryEvidence(jobs).reportedTotal,1)
})
for(const [label,edit] of [
 ['facet count conflict',c=>{c['Startup:173721'].jobListingCounts.roles[0].count=2}],
 ['facet role conflict',c=>{c['Startup:173721'].jobListingCounts.roles[0].name='Engineering'}],
 ['facet country conflict',c=>{c['Startup:173721'].jobListingCounts.acceptedRemoteLocations[0].name='United States'}],
 ['hidden current jobs section',c=>{c['Startup:173721'].hiddenSections=['JOBS']}],
 ['native India removed',c=>{c['JobListing:5206335'].acceptedRemoteLocationNames=[]}],
 ['new native pagination',c=>{const t=c['Startup:173721'];t[Object.keys(t).find(k=>k.startsWith('jobListingsConnection(')&&k.includes('after'))].totalPageCount=2}],
])test('current complete configured scope rejects '+label,async()=>{await assert.rejects(replay((url,body)=>url===BOARD?editState(body,edit):body),e=>e.failureKind==='parser_or_contract_error')})
for(const [label,edit] of [
 ['CSS-hidden native role list',(url,body)=>url===BOARD?body.replace('</head>','<style>section[data-test="JobsTab"]{opacity:0}</style></head>'):body],
 ['CSS-hidden own careers handoff',(url,body)=>url==='https://www.getswym.com/'?body.replace('</head>','<style>a[href*="careers"]{opacity:0}</style></head>'):body],
 ['CSS-hidden declared native handoff',(url,body)=>url==='https://www.getswym.com/careers'?body.replace('</head>','<style>a[href*="wellfound.com/company/swym/jobs"]{opacity:0}</style></head>'):body],
 ['CSS-hidden full native criteria',(url,body)=>url===DETAIL?body.replace('</head>','<style>#job-description p{display:none}</style></head>'):body],
 ['foreign native page-model carrier',(url,body)=>url===BOARD?body.replace(/(<script\b[^>]*id="__NEXT_DATA__"[^>]*>[\s\S]*?<\/script>)/,'<math>$1</math>'):body],
 ['foreign native JobPosting carrier',(url,body)=>url===DETAIL?body.replace(/(<script\b[^>]*type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>)/,'<math>$1</math>'):body],
 ['hidden delegated recruiting frame',(url,body)=>url==='https://www.getswym.com/'?body.replace('</head>','<div hidden><iframe src="https://other.example/jobs"></iframe></div></head>'):body],
 ['hijacked original sign-in frame',(url,body)=>url===BOARD?body.replace('src="/auth/google_one_tap"','src="https://other.example/jobs"'):body],
])test('current positive source holds '+label,async()=>{let changed=false;await assert.rejects(replay((url,body)=>{const next=edit(url,body);changed||=next!==body;return next}),e=>e.failureKind==='parser_or_contract_error');assert.equal(changed,true)})
test('real HTML template declarations do not activate another current native board',async()=>{
 const {jobs,reads}=await replay((_url,body)=>body.replace('</head>','<template><iframe src="https://other.example/jobs"></iframe><style>a,p{display:none}</style></template></head>'));assert.equal(reads,12);assert.equal(jobs.length,1)
})
test('current native source budget stops synchronous first-response work even before timer delivery',async()=>{
 let reads=0;await assert.rejects(replay((_url,body)=>{reads++;if(reads===1){const end=performance.now()+50;while(performance.now()<end){/* Exercise timer starvation. */}}return body},{sourceTimeoutMs:10}),e=>e.name==='TimeoutError');assert.equal(reads,1)
})
