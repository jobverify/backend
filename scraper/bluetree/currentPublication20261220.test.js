import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run,HOMEPAGE_URL,ABOUT_URL,hasOfficialHomepageSignal,hasOfficialAboutSignal} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const packets=['home','about'].map(name=>JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-'+name+'-20261220.json.gz',import.meta.url))))),bodies=packets.map(p=>Buffer.from(p.bodyBase64,'base64').toString('utf8')),urls=[HOMEPAGE_URL,ABOUT_URL,HOMEPAGE_URL,ABOUT_URL]
const response=(index,body=bodies[index])=>Object.defineProperty(new Response(body,{status:200,headers:packets[index].headers}),'url',{value:packets[index].url})
const provider=()=>getScraperCatalog().find(row=>row.source==='bluetree')
test('genuine current home and About publications reproduce old identity drift',()=>{assert.equal(hasOfficialHomepageSignal(bodies[0]),false);assert.equal(hasOfficialAboutSignal(bodies[1]),false)})
for(const registered of[false,true])test((registered?'registered':'public')+' reads only configured home and literal About in two cohorts with all scope held',async t=>{
 const calls=[];t.mock.method(globalThis,'fetch',async(url,init)=>{calls.push(url);assert.equal(url,urls[calls.length-1]);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');return response((calls.length-1)%2)})
 const jobs=await(registered?createCatalogScraper(provider()).run({}):run()),audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs),observations=readSourceObservationEvidence(jobs,'bluetree')
 assert.deepEqual(calls,urls);assert.equal(jobs.length,0);assert.equal(audit.originalCorporateDocuments.length,4)
 for(const[index,row]of audit.originalCorporateDocuments.entries())assert.equal(row.originalHTML,bodies[index%2])
 assert.equal(audit.browserActivationVerified,false);assert.equal(audit.programmesExecuted,false);assert.equal(audit.companyInventoryQualified,false);assert.equal(audit.closingCorporateIdentityMatched,true)
 assert(audit.nativeDeclarations.some(row=>row.href===ABOUT_URL&&row.label==='About Us'&&row.qualifiedRecruitmentAuthority===false))
 assert.equal(inventory.status,'coverage-gap');assert.equal(inventory.pagesFetched,4);assert.equal(inventory.reportedTotal,null);assert.equal(inventory.lifecycleCleanupAllowed,false)
 assert.equal(observations.observedRecordCount,0);assert.equal(observations.observedVacancyCount,0);assert.equal(observations.companyIndiaTotal,null)
 const assessment=assessSoftFailureAcquisition(provider(),jobs);assert.equal(assessment.runnerOutcome.success,false);assert.equal(assessment.runnerOutcome.failureKind,'coverage_gap');assert.equal(assessment.cleanupOptions.replaceExisting,false)
})
for(const index of[0,1])test('rejected original '+(index?'About':'homepage')+' is retained before validation without generic recovery',async t=>{
 let calls=0;const controller=new AbortController(),changed=bodies[index].replace(/<title\b[^>]*>[\s\S]*?<\/title>/,'<title>Unrelated publisher</title>');assert.notEqual(changed,bodies[index])
 t.mock.method(globalThis,'fetch',async()=>{const current=calls++;if(current>index){controller.abort(0);throw 0}return response(current,current===index?changed:bodies[current])})
 await assert.rejects(createCatalogScraper(provider()).run({signal:controller.signal}),error=>{assert.match(error.message,/identity/);assert.equal(error.nativeCollectionEvidence.originalCorporateDocuments.length,index+1);assert.equal(error.nativeCollectionEvidence.originalCorporateDocuments[index].originalHTML,changed);return true});assert.equal(calls,index+1)
})
test('missing literal About declaration stops before that route',async t=>{
 let calls=0;const changed=bodies[0].replaceAll('href="/about-us"','href="/unrelated"').replaceAll('href="./about-us"','href="./unrelated"');assert.notEqual(changed,bodies[0])
 t.mock.method(globalThis,'fetch',async()=>{calls++;return response(0,changed)})
 await assert.rejects(run(),/declared|About/);assert.equal(calls,1)
})
test('About denial is terminal with an unread entity and no fallback',async t=>{
 let calls=0,reads=0,cancels=0;t.mock.method(globalThis,'fetch',async url=>{if(++calls===1)return response(0);const r=Object.defineProperty(new Response(new ReadableStream({cancel(){cancels++}},{highWaterMark:0}),{status:403,headers:{'content-type':'text/html'}}),'url',{value:url});r.body.getReader=()=>{reads++;throw Error('denied entity')};return r})
 await assert.rejects(createCatalogScraper(provider()).run({}),error=>error.httpStatus===403&&error.failureKind==='blocked_or_access_denied');assert.equal(calls,2);assert.equal(reads,0);assert.equal(cancels,1)
})
test('pre-entry caller cancellation is exact without reads',async t=>{
 for(const reason of[Object.freeze({caller:true}),null,0]){let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return response(0)});let caught=false;try{await run({signal:AbortSignal.abort(reason)})}catch(error){caught=true;assert.equal(error,reason)}assert(caught);assert.equal(calls,0)}
})
test('source deadline includes callback option access',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return response(0)})
 await assert.rejects(run({sourceTimeoutMs:10,get fetchPage(){const until=performance.now()+40;while(performance.now()<until){/* Consume option-access budget. */}return undefined}}),error=>error.name==='TimeoutError');assert.equal(calls,0)
})
test('new native recruitment declarations are retained without fetching or claiming India jobs',async t=>{
 let calls=0;const changed=bodies[0].replace('</body>','<a href="https://jobs.example.test/india">Open India roles</a></body>');assert.notEqual(changed,bodies[0])
 t.mock.method(globalThis,'fetch',async url=>{assert.equal(url,urls[calls]);return response(calls++%2,calls%2?changed:bodies[1])})
 const jobs=await run();assert.equal(jobs.length,0);assert.equal(calls,4);assert(jobs.nativeCollectionEvidence.declaredRecruitmentLinks.some(row=>row.href==='https://jobs.example.test/india'&&row.qualifiedRecruitmentAuthority===false));assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
test('explicit legacy timeout diagnostics cannot authorize company zero or cleanup',async()=>{
 let calls=0;const jobs=await run({fetchPage:async()=>{calls++;throw Error('fetch failed')}})
 assert.equal(calls,10);assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false);assert.equal(jobs.nativeCollectionEvidence.legacyCallbackDiagnostic,true)
})
