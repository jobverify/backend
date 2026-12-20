import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run,createAvataarScraper,FIRST_PARTY_ROOT_URL as HOME,EMPLOYER_URL,LISTING_URL} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const packets=['current-homepage20261220.json.gz','current-company20261220.json.gz'].map(name=>JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/'+name,import.meta.url)))))
const html=packets.map(p=>Buffer.from(p.bodyBase64,'base64').toString('utf8'))
const response=(url,body=html[url===HOME?0:1],status=200)=>Object.defineProperties(new Response(body,{status,headers:packets[url===HOME?0:1].headers}),{url:{value:url},redirected:{value:false}})
const provider=()=>getScraperCatalog().find(row=>row.source==='avataar')
for(const registered of [false,true])test((registered?'registered':'public')+' current literal company observations never synthesize an employer/India search',async t=>{
 const reads=[];t.mock.method(globalThis,'fetch',async(url,init)=>{reads.push(url);assert([HOME,EMPLOYER_URL].includes(url));assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');return response(url)})
 const jobs=await(registered?createCatalogScraper(provider()).run({}):run())
 assert.deepEqual(reads,[HOME,EMPLOYER_URL,HOME,EMPLOYER_URL]);assert.equal(jobs.length,0)
 const audit=jobs.nativeCollectionEvidence,evidence=readInventoryEvidence(jobs)
 assert.equal(audit.originalDocuments.length,4);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.rawVacancyRecords,null)
 for(const [index,doc]of audit.originalDocuments.entries()){assert.equal(doc.originalHTML,html[index%2]);assert.equal(doc.bodySHA256,packets[index%2].sha256)}
 assert.equal(audit.browserActivationVerified,false);assert.equal(audit.recruitmentAuthorityQualified,false);assert.equal(audit.currentEmployerIndiaSearchQualified,false)
 assert.equal(evidence.status,'coverage-gap');assert.equal(evidence.listingComplete,false);assert.equal(evidence.reportedTotal,null);assert.equal(evidence.indiaFacetCount,null);assert.equal(evidence.lifecycleCleanupAllowed,false)
 const assessment=assessSoftFailureAcquisition(provider(),jobs);assert.equal(assessment.runnerOutcome.partial,true);assert.equal(assessment.runnerOutcome.success,false);assert.equal(assessment.cleanupOptions.replaceExisting,false)
 assert.equal(jobs.softFailureRecruitmentRecovery,undefined);assert.equal(jobs.emptyOnlyRecruitmentRecovery,undefined)
})
for(const at of [0,1,2,3])test('fetched rejected document '+at+' is retained before identity validation',async t=>{
 let calls=0;const bad=html[at%2].replace(at%2?'<title>Avataar | LinkedIn</title>':'<title>AI-Native Transformations</title>','<title>Unrelated publisher</title>');assert.notEqual(bad,html[at%2])
 t.mock.method(globalThis,'fetch',async url=>response(url,calls++===at?bad:html[url===HOME?0:1]))
 let error;try{await run()}catch(value){error=value}
 assert.match(error.message,/identity/);assert.equal(calls,at+1)
 const docs=error.nativeCollectionEvidence.originalDocuments;assert.equal(docs.length,at+1);assert.equal(docs[at].originalHTML,bad);assert.equal(docs[at].identityQualified,false)
})
test('explicit historical transport cannot derive search authority from organization ID alone',async()=>{
 const reads=[]
 await assert.rejects(run({fetchImpl:async url=>{reads.push(url);assert.notEqual(url,LISTING_URL,'No synthesized employer search');return response(url)}}),{code:'AVATAAR_COVERAGE_GAP'})
 assert.deepEqual(reads,[HOME,EMPLOYER_URL])
})
for(const invoke of [run,options=>createAvataarScraper().run(options)])test('public entry clock precedes supported option reads',async t=>{
 let mono=0,calls=0;t.mock.method(performance,'now',()=>mono);t.mock.method(globalThis,'fetch',async()=>{calls++;return response(HOME)})
 await assert.rejects(invoke({sourceTimeoutMs:10,get fetchImpl(){mono=60;return undefined}}),{name:'TimeoutError'});assert.equal(calls,0)
})
for(const reason of [Object.freeze({caller:true}),null,0])test('caller reason is preserved after owned final cleanup '+String(reason),async t=>{
 const caller=new AbortController();let calls=0;t.mock.method(globalThis,'fetch',async(url,init)=>{if(++calls===4)init.signal.addEventListener('abort',()=>caller.abort(reason),{once:true});return response(url)})
 await assert.rejects(run({signal:caller.signal}),error=>Object.is(error,reason));assert.equal(calls,4)
})
for(const status of [301,401,403,429])test('default '+status+' is terminal before denied body and fallback',async t=>{
 let calls=0,readers=0,cancels=0;t.mock.method(globalThis,'fetch',async()=>{calls++;const denied=Object.defineProperty(new Response(new ReadableStream({cancel(){cancels++}},{highWaterMark:0}),{status,headers:{'content-type':'text/html'}}),'url',{value:HOME});denied.body.getReader=()=>{readers++;throw Error('Denied bytes forbidden')};return denied})
 await assert.rejects(createCatalogScraper(provider()).run({}),error=>error.httpStatus===status||error.status===status);assert.equal(calls,1);assert.equal(readers,0);assert.equal(cancels,1)
})
