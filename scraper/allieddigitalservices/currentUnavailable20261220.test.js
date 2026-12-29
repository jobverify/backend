import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import test from 'node:test'
import {run} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {classifyScraperError} from '../../scraper-support/utils/failureClassification.js'
import {canRecoverSoftRecruitmentFailure} from '../../scraper-support/utils/softFailureRecruitmentRecovery.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-unrendered-20261220.json.gz',import.meta.url))))
const packets=new Map(fixture.packets.map(packet=>{
 const bytes=Buffer.from(packet.bodyBase64,'base64')
 assert.equal(bytes.length,packet.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),packet.sha256)
 return [packet.url,{...packet,html:bytes.toString('utf8')}]
}))
const ROOT='https://www.allieddigital.net/',CAREERS=ROOT+'careers/',LIST=ROOT+'job-openings/',API=ROOT+'wp-json/wp/v2/awsm_job_openings'
const NOW='2026-12-20T20:24:52.000Z',marker='<p>[awsmjobs]</p>'
globalThis.fetch=async()=>{throw Error('Allied current fixture tests forbid network')}
function settings(change=page=>page){
 const calls=[]
 const fetchPage=async(url,request)=>{
  calls.push(url);assert.equal(request.method,'GET');assert.equal(request.redirect,'manual')
  const original=packets.get(url);assert(original,'Only captured authority URLs may be requested')
  const page=change({url,status:original.status,headers:new Headers(original.headers),body:original.html})
  return {...page,text:async()=>page.body}
 }
 return {calls,options:{now:NOW,fetchPage}}
}
async function failure(operation){try{await operation()}catch(error){return error}assert.fail('Unavailable listing must not return an empty successful array')}
const unavailable=error=>assert.deepEqual(classifyScraperError(error),{softFailure:true,upstreamOutage:true,failureKind:'source_inventory_unavailable'})

test('the actual unrendered jobs shortcode retains four brief announcements and unknown inventory',async()=>{
 const {calls,options}=settings(),error=await failure(()=>run(options));unavailable(error)
 assert.equal(error.abortRetries,true);assert.equal(error.lifecycleCleanupAllowed,false)
 assert.equal(error.inventoryEvidence.listingComplete,false);assert.equal(error.inventoryEvidence.reportedTotal,null);assert.equal(error.inventoryEvidence.indiaFacetCount,null)
 const evidence=error.nativeCollectionEvidence
 assert.equal(evidence.source,'allieddigitalservices');assert.equal(evidence.observedRecordCount,4)
 assert.equal(evidence.observedVacancyCount,0);assert.equal(evidence.observedListingCount,null)
 assert.equal(evidence.declaredBoardInventoryComplete,false);assert.equal(evidence.sourceScopeComplete,false)
 assert.equal(evidence.companyGlobalTotal,null);assert.equal(evidence.companyIndiaTotal,null)
 assert.equal(evidence.observations.length,4);assert.equal(evidence.publicPages.length,3)
 assert.deepEqual(evidence.observations.map(row=>row.nativePublishedRequestId),[null,'7734','7748','7762'])
 for(const row of evidence.observations){
  assert.equal(row.sourceRecordKind,'corporate-hiring-table-announcement');assert.equal(row.country,null)
  assert.equal(row.sourceDetailComplete,false);assert.equal(row.jobDescription,null);assert.equal(row.sourcePublicationReachabilityQualified,false)
  assert.equal(row.lifecycleCleanupAllowed,false);assert.match(row.nativePublicRowHtml,/<tr/)
 }
 assert.deepEqual(calls,[ROOT,CAREERS,LIST]);assert.equal(evidence.unavailableListing.originalShortcodeHtml,marker)
 assert.equal(evidence.unavailableListing.reason,'unrendered-native-jobs-shortcode')
})

test('the registered source preserves this terminal upstream evidence without generic recovery',async()=>{
 const rows=getScraperCatalog().filter(row=>row.source==='allieddigitalservices');assert.equal(rows.length,1)
 const {calls,options}=settings(),error=await failure(()=>createCatalogScraper(rows[0]).run(options));unavailable(error)
 assert.equal(error.nativeCollectionEvidence.observations.length,4);assert.equal(canRecoverSoftRecruitmentFailure(error),false)
 assert.equal(rows[0].companyGlobalTotal,null);assert.equal(rows[0].lifecycleCleanupAllowed,false)
 assert.deepEqual(calls,[ROOT,CAREERS,LIST])
})

test('hidden, inert, duplicated, out-of-page or different shortcodes do not acquire the precise unavailable classification',async()=>{
 const replacements=['<p hidden>[awsmjobs]</p>','<p style="display:none">[awsmjobs]</p>','<p style="opacity:0">[awsmjobs]</p>','<template>'+marker+'</template>',marker+marker,'<p>[anotherjobs]</p>','<script>const example="[awsmjobs]";</script>']
 for(const replacement of replacements){
  const {options}=settings(page=>page.url===LIST?{...page,body:page.body.replace(marker,replacement)}:page)
  const error=await failure(()=>run(options));assert.notEqual(classifyScraperError(error).failureKind,'source_inventory_unavailable')
  assert.equal(error.nativeCollectionEvidence,undefined)
 }
 const {options}=settings(page=>page.url===LIST?{...page,body:page.body.replace(marker,'').replace('</footer>','</footer>'+marker)}:page)
 assert.notEqual(classifyScraperError(await failure(()=>run(options))).failureKind,'source_inventory_unavailable')
})

test('a conflicting native listing or changed corporate identity remains a contract failure',async()=>{
 for(const change of [
  page=>page.url===LIST?{...page,body:page.body.replace(marker,marker+'<div class="awsm-job-listings" data-listings="10"></div>')}:page,
  page=>page.url===LIST?{...page,body:page.body.replace('data-elementor-id="4531"','data-elementor-id="9999"')}:page,
  page=>page.url===ROOT?{...page,body:page.body.replace('rel="canonical" href="'+ROOT+'"','rel="canonical" href="https://example.invalid/"')}:page
 ]){
  const {options}=settings(change),error=await failure(()=>run(options))
  assert.notEqual(classifyScraperError(error).failureKind,'source_inventory_unavailable')
 }
})

test('record and audit observers receive the retained evidence once, with complete original pages',async()=>{
 const {options}=settings(),records=[],audits=[]
 const error=await failure(()=>run({...options,onRecords:rows=>records.push(rows),onAudit:audit=>audits.push(audit)}));unavailable(error)
 assert.equal(records.length,1);assert.equal(audits.length,1);assert.deepEqual(records[0],error.nativeCollectionEvidence.observations)
 assert.equal(audits[0].declaredBoardInventoryComplete,false);assert.equal(audits[0].nativeWordPressReportedTotal,null)
 for(const page of audits[0].publicPages){const original=packets.get(page.url);assert.equal(page.html,original.html);assert.equal(page.sha256,original.sha256)}
})

test('observer cancellation stays opaque and cannot become an unavailable-inventory error',async()=>{
 for(const observer of ['onRecords','onAudit']){
  const {options}=settings(),controller=new AbortController(),reason={stop:observer};let calls=0
  const error=await failure(()=>run({...options,signal:controller.signal,[observer]:()=>{calls++;controller.abort(reason);return new Promise(()=>{})}}))
  assert.equal(error,reason);assert.equal(calls,1)
 }
 const {calls,options}=settings(),controller=new AbortController(),reason={stop:'before-request'};controller.abort(reason)
 assert.equal(await failure(()=>run({...options,signal:controller.signal})),reason);assert.equal(calls.length,0)
})

test('an output cap cannot turn unavailable inventory into zero inventory',async()=>{
 const {options}=settings(),error=await failure(()=>run({...options,maxJobs:0}));unavailable(error)
 assert.equal(error.nativeCollectionEvidence.observedRecordCount,4);assert.equal(error.nativeCollectionEvidence.observedListingCount,null)
 assert.equal(error.inventoryEvidence.reportedTotal,null);assert.equal(error.inventoryEvidence.listingComplete,false)
})

test('a synthetic restored native board still follows the existing two-detail-pass acquisition',async()=>{
 const detailURL=ROOT+'jobs/synthetic-engineer/',criteria='<p>Maintain systems and document incidents. Three years of operations experience required.</p>'
 const record={id:4596,type:'awsm_job_openings',status:'publish',link:detailURL,title:{rendered:'Synthetic Engineer'},content:{rendered:criteria},date_gmt:'2026-12-01T10:00:00'}
 const posting={'@type':'JobPosting',title:'Synthetic Engineer',hiringOrganization:{name:'Allied Digital Services',sameAs:ROOT},description:criteria,datePosted:'2026-12-01T10:00:00Z',employmentType:'FULL_TIME',jobLocation:{'@type':'Place',address:{'@type':'PostalAddress',addressLocality:'Pune',addressCountry:'IN'}}}
 const detail='<html><head><link rel="canonical" href="'+detailURL+'"><link rel="alternate" type="application/json" href="'+API+'/4596"><script type="application/ld+json">'+JSON.stringify(posting)+'</script></head><body>Allied Digital Services<div class="awsm-job-content"><h1>Synthetic Engineer</h1><div class="awsm-job-entry-content">'+criteria+'</div><div class="awsm-job-specification-job-location"><span class="awsm-job-specification-term">Pune, India</span></div><div class="awsm-job-specification-job-category"><span class="awsm-job-specification-term">Engineering</span></div></div></body></html>'
 const calls=[],audits=[]
 let listingVisits=0,unavailableOnFinal=false
 const options={now:NOW,onAudit:audit=>audits.push(audit),fetchPage:async url=>{
  calls.push(url)
  if(url===API+'?per_page=100&page=1')return {status:200,url,body:JSON.stringify([record]),headers:new Headers({'x-wp-total':'1','x-wp-totalpages':'1'})}
  if(url===detailURL)return {status:200,url,body:detail,headers:new Headers()}
  const original=packets.get(url);assert(original)
  const missing=url===LIST&&++listingVisits===2&&unavailableOnFinal
  const body=url===LIST&&!missing?original.html.replace(marker,'<div class="awsm-job-listings" data-listings="10"><div id="awsm-grid-item-4596"><a href="'+detailURL+'">Synthetic Engineer</a></div></div>'):original.html
  return {status:200,url,body,headers:new Headers(original.headers)}
 }}
 const jobs=await run(options)
 assert.equal(jobs.length,1);assert.equal(jobs[0].country,'India');assert.equal(jobs[0].sourceDetailComplete,true)
 assert.equal(calls.filter(url=>url===detailURL).length,2);assert.equal(audits[0].observations.length,5)
 assert.equal(audits[0].declaredBoardInventoryComplete,true);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(audits[0].lifecycleCleanupAllowed,false)
 calls.length=0;audits.length=0;listingVisits=0;unavailableOnFinal=true
 const error=await failure(()=>run(options));unavailable(error)
 assert.equal(error.nativeCollectionEvidence.phase,'final-inventory')
 assert.equal(error.nativeCollectionEvidence.observations.length,5)
 assert.equal(error.nativeCollectionEvidence.observedVacancyCount,1)
 assert.equal(error.nativeCollectionEvidence.observations[0].jobId,'4596')
 assert.equal(error.nativeCollectionEvidence.observations[0].sourceDetailComplete,true)
 assert.equal(error.nativeCollectionEvidence.observedListingCount,null)
 assert.equal(error.nativeCollectionEvidence.declaredBoardInventoryComplete,false)
 assert.equal(error.lifecycleCleanupAllowed,false)
})
