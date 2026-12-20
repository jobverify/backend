import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run,createChakraVenturesScraper,HOMEPAGE_URL as HOME} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const p=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-homepage20261220.json.gz',import.meta.url)))),html=Buffer.from(p.bodyBase64,'base64').toString()
const response=(body=html,status=200)=>Object.defineProperties(new Response(body,{status,headers:p.headers}),{url:{value:HOME},redirected:{value:false}}),provider=()=>getScraperCatalog().find(row=>row.source==='chakraventures')
for(const registered of [false,true])test((registered?'registered':'public')+' default retains current literal parking navigation without guessed routes or company zero',async t=>{
 const reads=[];t.mock.method(globalThis,'fetch',async(url,init)=>{reads.push(url);assert.equal(url,HOME,'No guessed careers/jobs, sale page or implicit successor');assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');return response()})
 const jobs=await(registered?createCatalogScraper(provider()).run({}):run()),audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs)
 assert.deepEqual(reads,[HOME,HOME]);assert.equal(jobs.length,0);assert.equal(audit.originalCorporateDocuments.length,2)
 for(const doc of audit.originalCorporateDocuments){assert.equal(doc.originalHTML,html);assert.equal(doc.bodySHA256,p.sha256);assert.equal(doc.literalDeclarationMatched,true)}
 assert.equal(audit.declaredSuccessor.url,new URL('/lander',HOME).href);assert.equal(audit.declaredSuccessor.currentlyFetched,false);assert.equal(audit.declaredSuccessor.qualifiedRecruitmentAuthority,false)
 assert.equal(audit.rawVacancyRecords,null);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.browserActivationVerified,false);assert.equal(audit.companyInventoryQualified,false)
 assert.equal(inventory.status,'coverage-gap');assert.equal(inventory.listingComplete,false);assert.equal(inventory.reportedTotal,null);assert.equal(inventory.indiaFacetCount,null);assert.equal(inventory.lifecycleCleanupAllowed,false)
 const assessment=assessSoftFailureAcquisition(provider(),jobs);assert.equal(assessment.runnerOutcome.success,false);assert.equal(assessment.runnerOutcome.partial,true);assert.equal(assessment.cleanupOptions.replaceExisting,false)
 assert.equal(jobs.softFailureRecruitmentRecovery,undefined);assert.equal(jobs.emptyOnlyRecruitmentRecovery,undefined)
})
for(const at of [0,1])test('changed '+(at?'closing':'opening')+' full HTML is retained before literal declaration validation',async t=>{
 let calls=0;const changed=html.replace('/lander','/unreviewed-successor');assert.notEqual(changed,html)
 t.mock.method(globalThis,'fetch',async()=>response(calls++===at?changed:html))
 await assert.rejects(run(),error=>{const docs=error.nativeCollectionEvidence.originalCorporateDocuments;assert.equal(docs.length,at+1);assert.equal(docs[at].originalHTML,changed);assert.equal(docs[at].literalDeclarationMatched,false);return /publication|declaration/.test(error.message)})
 assert.equal(calls,at+1)
})
test('an unavailable configured origin remains a one-request failure instead of a timeout-only empty result',async t=>{
 const failure=Object.assign(Error('Synthetic connect timeout'),{cause:{code:'UND_ERR_CONNECT_TIMEOUT'}});let calls=0;t.mock.method(globalThis,'fetch',async url=>{calls++;assert.equal(url,HOME);throw failure})
 await assert.rejects(createCatalogScraper(provider()).run({}),error=>{assert.equal(error,failure);assert.equal(error.nativeCollectionEvidence.companyInventoryQualified,false);assert.equal(error.nativeCollectionEvidence.lifecycleCleanupAllowed,false);return true});assert.equal(calls,1)
})
for(const invoke of [run,options=>createChakraVenturesScraper().run(options)])test('entry budget covers supported probeUrl getter before physical requests',async t=>{
 let mono=0,calls=0;t.mock.method(performance,'now',()=>mono);t.mock.method(globalThis,'fetch',async()=>{calls++;return response()})
 await assert.rejects(invoke({sourceTimeoutMs:10,get probeUrl(){mono=60;return undefined}}),{name:'TimeoutError'});assert.equal(calls,0)
})
for(const reason of [Object.freeze({caller:'Chakra'}),null,0])test('final owned cleanup preserves original caller '+String(reason),async t=>{
 const caller=new AbortController();let calls=0;t.mock.method(globalThis,'fetch',async(url,init)=>{if(++calls===2)init.signal.addEventListener('abort',()=>caller.abort(reason),{once:true});return response()})
 await assert.rejects(run({signal:caller.signal}),error=>Object.is(error,reason));assert.equal(calls,2)
})
for(const status of [301,401,403,429])test('current '+status+' is terminal before denied entity or generic recovery',async t=>{
 let calls=0,readers=0,cancels=0;t.mock.method(globalThis,'fetch',async()=>{calls++;const denied=Object.defineProperties(new Response(new ReadableStream({cancel(){cancels++}},{highWaterMark:0}),{status,headers:{'content-type':'text/html'}}),{url:{value:HOME},redirected:{value:false}});denied.body.getReader=()=>{readers++;throw Error('Denied entity must remain unread')};return denied})
 await assert.rejects(createCatalogScraper(provider()).run({}),error=>error.httpStatus===status||error.status===status);assert.equal(calls,1);assert.equal(readers,0);assert.equal(cancels,1)
})
