import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run,BASEEL_DOT_COM,BASEEL_DOT_IN} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const packets=['com','in'].map(name=>JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-'+name+'-20261220.json.gz',import.meta.url))))),urls=[BASEEL_DOT_COM.homepageUrl,BASEEL_DOT_IN.homepageUrl]
const response=(packet,body=Buffer.from(packet.bodyBase64,'base64'))=>Object.defineProperty(new Response(body,{status:packet.status,headers:packet.headers}),'url',{value:packet.url})
const provider=()=>getScraperCatalog().find(row=>row.source==='baseel')

for(const registered of [false,true])test((registered?'registered':'public')+' current corporate documents remain held without probing assets or guessed routes',async t=>{
 const requests=[]
 t.mock.method(globalThis,'fetch',async(url,init)=>{requests.push(url);assert(urls.includes(url),'Undeclared acquisition '+url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');return response(packets[urls.indexOf(url)])})
 const jobs=await(registered?createCatalogScraper(provider()).run({}):run())
 assert.deepEqual(requests,urls);assert.equal(jobs.length,0)
 const inventory=readInventoryEvidence(jobs),observations=readSourceObservationEvidence(jobs,'baseel')
 assert.equal(inventory.status,'coverage-gap');assert.equal(inventory.pagesFetched,2);assert.equal(inventory.listingComplete,false);assert.equal(inventory.lifecycleCleanupAllowed,false);assert.equal(inventory.reportedTotal,null);assert.equal(inventory.indiaFacetCount,null)
 assert.equal(observations.observedRecordCount,0);assert.equal(observations.sourceScopeComplete,false);assert.equal(observations.companyIndiaTotal,null)
 assert.equal(jobs.nativeCollectionEvidence.originalCorporateDocuments.length,2);assert.equal(jobs.nativeCollectionEvidence.browserActivationVerified,false)
 for(const [index,document] of jobs.nativeCollectionEvidence.originalCorporateDocuments.entries()){assert.equal(document.originalHTML,Buffer.from(packets[index].bodyBase64,'base64').toString('utf8'));assert.equal(document.bodySHA256,packets[index].sha256)}
 const outcome=assessSoftFailureAcquisition(provider(),jobs).runnerOutcome;assert.equal(outcome.success,false);assert.equal(outcome.failureKind,'coverage_gap');assert.equal(outcome.eligibleJobs,0)
})

test('registered current identity rejection does not start generic recovery',async t=>{
 const controller=new AbortController(),requests=[]
 t.mock.method(globalThis,'fetch',async url=>{requests.push(url);if(requests.length>1){controller.abort(0);throw 0}return response(packets[0],'<title>Unrelated publisher</title>')})
 let error
 try{await createCatalogScraper(provider()).run({signal:controller.signal})}catch(value){error=value}
 assert.deepEqual(requests,[urls[0]]);assert.match(error.message,/identity|corporate|homepage/i);assert.equal(error.lifecycleCleanupAllowed,false)
})

test('default denied corporate response is terminal and its body stays unread',async t=>{
 let reads=0,cancels=0,calls=0
 const denied=Object.defineProperty(new Response(new ReadableStream({cancel(){cancels++}},{highWaterMark:0}),{status:403,headers:{'content-type':'text/html'}}),'url',{value:urls[0]})
 denied.body.getReader=()=>{reads++;throw Error('Denied bytes must remain unread')}
 t.mock.method(globalThis,'fetch',async()=>{calls++;return denied})
 await assert.rejects(run(),error=>error.httpStatus===403&&error.failureKind==='blocked_or_access_denied')
 assert.equal(calls,1);assert.equal(reads,0);assert.equal(cancels,1)
})

test('already-cancelled calls preserve exact opaque and falsy caller reasons',async t=>{
 t.mock.method(globalThis,'fetch',async()=>{throw Error('No acquisition after cancellation')})
 for(const reason of [Object.freeze({cancelled:true}),null,0]){let thrown=false;try{await run({signal:AbortSignal.abort(reason)})}catch(error){thrown=true;assert.equal(error,reason)}assert.equal(thrown,true)}
})

test('caller cancellation after first response prevents the second domain read',async t=>{
 const controller=new AbortController(),reason=Object.freeze({cancelled:true}),requests=[]
 t.mock.method(globalThis,'fetch',async url=>{requests.push(url);controller.abort(reason);return response(packets[0])})
 let thrown=false;try{await run({signal:controller.signal})}catch(error){thrown=true;assert.equal(error,reason)}
 assert.equal(thrown,true);assert.deepEqual(requests,[urls[0]])
})

test('partial historical callbacks cannot mix diagnostic bytes with default networking',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('Unexpected network')})
 await assert.rejects(run({fetchPage:async()=>{calls++;return{status:200,url:urls[0],html:''}}}),/both|paired|metadata-free/i)
 assert.equal(calls,0)
})

test('the original corporate capture is evidence of a product website, not a current India vacancy',()=>{
 assert.equal(packets[0].status,200);assert.equal(packets[0].bytes,710746);assert.equal(packets[1].bytes,118137)
 const html=Buffer.from(packets[1].bodyBase64,'base64').toString('utf8');assert.match(html,/DPDP Compliance Made Simple/);assert.match(html,/India/)
})
