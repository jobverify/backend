import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {run,HOMEPAGE_URL} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-homepage-20261220.json.gz',import.meta.url)))).packets[0]
const genuine=Buffer.from(fixture.bodyBase64,'base64').toString('utf8')
function exchange(t,alter=html=>html,onRead=()=>{}){
 const saved=globalThis.fetch,reads=[]
 const fetchImpl=async(input,init)=>{const url=String(input);assert.equal(url,HOMEPAGE_URL,'No guessed routes or generic fallback');assert(reads.length<2);const html=alter(genuine,reads.length+1);reads.push({url,init,html});onRead(init,reads.length);return Object.defineProperties(new Response(html,{status:200,headers:fixture.headers}),{url:{value:url},redirected:{value:false}})}
 globalThis.fetch=fetchImpl;t.after(()=>{globalThis.fetch=saved});return{reads,options:{fetchImpl,requestIntervalMs:0}}
}
function assertHeld(jobs){
 assert.equal(jobs.length,0);const inventory=readInventoryEvidence(jobs),observation=readSourceObservationEvidence(jobs,'fabel'),audit=jobs.nativeCollectionEvidence
 assert.equal(inventory?.status,'coverage-gap');assert.equal(inventory.listingComplete,false);assert.equal(inventory.lifecycleCleanupAllowed,false);assert.equal(inventory.reportedTotal,null);assert.equal(inventory.indiaFacetCount,null)
 assert.equal(observation?.sourceScopeComplete,false);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.lifecycleCleanupAllowed,false);assert.equal(audit.companyIdentityQualified,true);assert.equal(audit.browserActivationVerified,false)
}
test('Fabel genuine current New Delhi publication retains two full originals with unknown inventory',async t=>{
 const mock=exchange(t),jobs=await run(mock.options);assertHeld(jobs);assert.equal(mock.reads.length,2)
 for(const [i,row] of jobs.nativeCollectionEvidence.originalCorporateDocuments.entries()){assert.equal(row.originalHTML,mock.reads[i].html);assert.equal(row.phase,i?'closing':'opening')}
 for(const {init} of mock.reads){assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')}
})
test('Fabel default registered boundary keeps current publication partial without guessed recovery',async t=>{
 const mock=exchange(t),provider=getScraperCatalog().find(p=>p.source==='fabel'),jobs=await createCatalogScraper(provider).run({signal:new AbortController().signal})
 assertHeld(jobs);assert.equal(mock.reads.length,2);assert.equal(provider.authoritativeCurrentPublication,true);assert.equal(provider.verifiedOn,null)
 const assessment=assessSoftFailureAcquisition(provider,jobs);assert.equal(assessment.runnerOutcome.partial,true);assert.equal(assessment.runnerOutcome.failureKind,'coverage_gap');assert.equal(assessment.cleanupOptions.replaceExisting,false)
})
test('Fabel current recognition does not turn a generic India mention or new literal careers link into qualified vacancies',async t=>{
 const mock=exchange(t,html=>html.replace('</body>','<p>India careers</p><a href="/careers">Careers</a></body>')),jobs=await run(mock.options);assertHeld(jobs)
 assert.equal(mock.reads.length,2);assert(jobs.nativeCollectionEvidence.observedRecruitingLinks.some(link=>link.url==='https://www.fabelservices.net/careers'))
})
for(const closing of [false,true])test('Fabel '+(closing?'closing':'opening')+' rejected identity retains complete fetched HTML',async t=>{
 let changed
 const mock=exchange(t,(html,n)=>{if(n!==(closing?2:1))return html;changed=html.replace(/https:\/\/www\.fabelservices\.net(?=["']\s*\/?\s*>)/g,'https://foreign.invalid');assert.notEqual(changed,html);return changed})
 await assert.rejects(run(mock.options),error=>{assert.match(error.message,/canonical|identity/i);assert.equal(error.nativeCollectionEvidence.originalCorporateDocuments.at(-1).originalHTML,changed);assert.equal(error.nativeCollectionEvidence.sourceScopeComplete,false);return true})
 assert.equal(mock.reads.length,closing?2:1)
})
for(const status of [301,401,403,429])test('Fabel actual HTTP'+status+' stops before its entity and never retries',async t=>{
 const saved=globalThis.fetch;let reads=0,pulls=0,cancels=0
 globalThis.fetch=async()=>{reads++;return Object.defineProperties(new Response(new ReadableStream({pull(){pulls++},cancel(){cancels++}},{highWaterMark:0}),{status,headers:{'content-type':'text/html',location:'https://foreign.invalid/'}}),{url:{value:HOMEPAGE_URL},redirected:{value:false}})};t.after(()=>{globalThis.fetch=saved})
 await assert.rejects(run({signal:new AbortController().signal}),error=>(error.status??error.httpStatus)===status);assert.equal(reads,1);assert.equal(pulls,0);assert.equal(cancels,1)
})
test('Fabel original preaborted caller wins before reading callback options',async()=>{
 for(const reason of [Object.freeze({fabel:'preabort'}),null,0]){const caller=new AbortController();caller.abort(reason);let getters=0,rejected=false;try{await run({signal:caller.signal,get fetchPage(){getters++;throw Error('secondary')}})}catch(error){rejected=true;assert.equal(error,reason)}assert.equal(rejected,true);assert.equal(getters,0)}
})
test('Fabel public entry includes supported option getter time before physical reads',async t=>{
 const mock=exchange(t)
 await assert.rejects(run({...mock.options,sourceTimeoutMs:10,get requestTimeoutMs(){Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,30);return 1000}}),error=>error.name==='TimeoutError');assert.equal(mock.reads.length,0)
})
test('Fabel final owned cleanup preserves original object/null/zero caller reasons',async t=>{
 for(const reason of [Object.freeze({fabel:'completion'}),null,0]){const caller=new AbortController(),mock=exchange(t,undefined,(init,n)=>{if(n===2)init.signal.addEventListener('abort',()=>caller.abort(reason),{once:true})});let rejected=false;try{await run({...mock.options,signal:caller.signal})}catch(error){rejected=true;assert.equal(error,reason)}assert.equal(rejected,true);assert.equal(mock.reads.length,2)}
})
