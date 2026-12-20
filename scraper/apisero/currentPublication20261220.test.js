import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run,HOMEPAGE_URL,hasParentAboutPageSignal} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const packets=['entry','handoff','about','careers'].map(name=>JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-'+name+'-20261220.json.gz',import.meta.url))))),urls=packets.map(packet=>packet.url),bodies=packets.map(packet=>packet.bodyBase64?Buffer.from(packet.bodyBase64,'base64').toString('utf8'):null)
const response=(packet,body=packet.bodyBase64?Buffer.from(packet.bodyBase64,'base64'):null)=>Object.defineProperty(new Response(body,{status:packet.status,headers:packet.headers}),'url',{value:packet.url})
const provider=()=>getScraperCatalog().find(row=>row.source==='apisero')
test('current genuine parent title reproduces the archived identity drift',()=>{assert.equal(hasParentAboutPageSignal(bodies[2]),false);assert(/<title\b[^>]*>About us \| NTT DATA<\/title>/.test(bodies[2]),'The genuine parent title includes the NTT DATA brand')})
for(const registered of [false,true])test((registered?'registered':'public')+' follows only the exact declared redirect chain and preserves the parent careers hold',async t=>{
 const requests=[];let deniedReads=0,cancels=0
 t.mock.method(globalThis,'fetch',async(url,init)=>{requests.push(url);assert.equal(url,urls[requests.length-1]);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');const packet=packets[requests.length-1]
  if(packet.status===200)return response(packet)
  const result=response(packet,new ReadableStream({cancel(){cancels++}},{highWaterMark:0}));result.body.getReader=()=>{deniedReads++;throw Error('Redirect entity is not required')};return result
 })
 const jobs=await(registered?createCatalogScraper(provider()).run({}):run())
 assert.deepEqual(requests,urls);assert.equal(deniedReads,0);assert.equal(cancels,2);assert.equal(jobs.length,0)
 const audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs),observations=readSourceObservationEvidence(jobs,'apisero')
 assert.equal(audit.originalDocuments.length,4);assert.deepEqual(audit.originalDocuments.map(row=>row.status),[302,302,200,200]);assert.equal(audit.originalDocuments[2].originalHTML,bodies[2]);assert.equal(audit.originalDocuments[3].originalHTML,bodies[3]);assert(audit.declaredRecruitmentLinks.some(row=>row.href==='https://careers.nttdata.com/'));assert.equal(audit.browserActivationVerified,false)
 assert.equal(inventory.status,'coverage-gap');assert.equal(inventory.pagesFetched,4);assert.equal(inventory.listingComplete,false);assert.equal(inventory.lifecycleCleanupAllowed,false);assert.equal(inventory.reportedTotal,null)
 assert.equal(observations.observedRecordCount,1);assert.equal(observations.observedVacancyCount,0);assert.equal(observations.companyIndiaTotal,null)
 const assessment=assessSoftFailureAcquisition(provider(),jobs);assert.equal(assessment.runnerOutcome.success,false);assert.equal(assessment.runnerOutcome.failureKind,'coverage_gap');assert.equal(assessment.cleanupOptions.replaceExisting,false)
})
test('registered parent identity rejection retains the rejected original without recovery',async t=>{
 const requests=[],controller=new AbortController(),changed=bodies[2].replace(/<title\b[^>]*>About us \| NTT DATA<\/title>/,'<title>Unrelated publisher</title>')
 assert.notEqual(changed,bodies[2],'The title mutation must change the captured document')
 t.mock.method(globalThis,'fetch',async url=>{requests.push(url);if(requests.length>3){controller.abort(0);throw 0}return response(packets[requests.length-1],requests.length===3?changed:null)})
 await assert.rejects(createCatalogScraper(provider()).run({signal:controller.signal}),error=>{assert.match(error.message,/identity/);assert.equal(error.nativeCollectionEvidence.originalDocuments.length,3);assert.equal(error.nativeCollectionEvidence.originalDocuments[2].originalHTML,changed);return true});assert.deepEqual(requests,urls.slice(0,3))
})
test('unqualified replacement redirect is not followed and retains received Location',async t=>{
 let calls=0;const packet={...packets[0],headers:{...packets[0].headers,location:'https://unrelated.example/jobs'}}
 t.mock.method(globalThis,'fetch',async()=>{calls++;return response(packet)})
 await assert.rejects(run(),error=>{assert.match(error.message,/redirect/);assert.equal(error.nativeCollectionEvidence.receipts[0].headers.location,packet.headers.location);return true});assert.equal(calls,1)
})
test('genuine-looking parent HTTP200 at configured entry remains retained and unqualified',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return response({...packets[2],url:HOMEPAGE_URL})})
 await assert.rejects(run(),error=>{assert.equal(error.nativeCollectionEvidence.originalDocuments[0].originalHTML,bodies[2]);assert.equal(error.lifecycleCleanupAllowed,false);return true});assert.equal(calls,1)
})
test('parent handoff HTTP403 is terminal and body stays unread',async t=>{
 let calls=0,reads=0,cancels=0
 t.mock.method(globalThis,'fetch',async url=>{calls++;if(calls===1)return response(packets[0]);const denied=Object.defineProperty(new Response(new ReadableStream({cancel(){cancels++}},{highWaterMark:0}),{status:403,headers:{'content-type':'text/html'}}),'url',{value:url});denied.body.getReader=()=>{reads++;throw Error('Denied reader')};return denied})
 await assert.rejects(createCatalogScraper(provider()).run({}),error=>error.httpStatus===403&&error.failureKind==='blocked_or_access_denied');assert.equal(calls,2);assert.equal(reads,0);assert.equal(cancels,1)
})
test('caller cancellation before entry or during the first redirect is exact',async t=>{
 for(const reason of [Object.freeze({cancelled:true}),null,0]){
  let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return response(packets[0])});let caught=false;try{await run({signal:AbortSignal.abort(reason)})}catch(error){caught=true;assert.equal(error,reason)}assert(caught);assert.equal(calls,0)
 }
 const controller=new AbortController(),reason=Object.freeze({during:true});let calls=0
 t.mock.method(globalThis,'fetch',async()=>{calls++;controller.abort(reason);return response(packets[0])})
 let caught=false;try{await run({signal:controller.signal})}catch(error){caught=true;assert.equal(error,reason)}assert(caught);assert.equal(calls,1)
})
test('source deadline starts before supported callback option access',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return response(packets[0])})
 await assert.rejects(run({sourceTimeoutMs:10,get fetchPage(){const until=performance.now()+40;while(performance.now()<until){/* Spend option-access budget. */}return undefined}}),error=>error.name==='TimeoutError');assert.equal(calls,0)
})
test('missing literal parent careers declaration stops before careers acquisition',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{const packet=packets[calls++];return response(packet,calls===3?bodies[2].replaceAll('href="/en-us/careers"','href="/unrelated"'):null)})
 await assert.rejects(run(),/declared|career/i);assert.equal(calls,3)
})
