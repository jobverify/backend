import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run,createBaaziGamesScraper,HOMEPAGE_URL} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const p=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-homepage20261220.json.gz',import.meta.url)))),html=Buffer.from(p.bodyBase64,'base64').toString('utf8')
const response=(body=html,status=200)=>Object.defineProperties(new Response(body,{status,headers:p.headers}),{url:{value:HOMEPAGE_URL},redirected:{value:false}})
const provider=()=>getScraperCatalog().find(row=>row.source==='baazigames')

for(const registered of [false,true])test((registered?'registered':'public')+' default retains current gaming notice without synthesizing LinkedIn authority',async t=>{
 const reads=[];t.mock.method(globalThis,'fetch',async(url,init)=>{reads.push(url);assert.equal(url,HOMEPAGE_URL,'No unlinked profile, company-ID search or guessed route');assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');return response()})
 const jobs=await(registered?createCatalogScraper(provider()).run({}):run())
 assert.deepEqual(reads,[HOMEPAGE_URL,HOMEPAGE_URL]);assert.equal(jobs.length,0)
 const audit=jobs.nativeCollectionEvidence,evidence=readInventoryEvidence(jobs)
 assert.equal(audit.originalCorporateDocuments.length,2);assert.equal(audit.rawVacancyRecords,null);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
 assert.equal(audit.browserActivationVerified,false);assert.equal(audit.declaredRecruitmentLinks.length,0)
 for(const doc of audit.originalCorporateDocuments){assert.equal(doc.originalHTML,html);assert.equal(doc.bodySHA256,p.sha256)}
 assert.equal(evidence.status,'coverage-gap');assert.equal(evidence.listingComplete,false);assert.equal(evidence.lifecycleCleanupAllowed,false);assert.equal(evidence.reportedTotal,null);assert.equal(evidence.indiaFacetCount,null)
 const assessment=assessSoftFailureAcquisition(provider(),jobs);assert.equal(assessment.runnerOutcome.partial,true);assert.equal(assessment.runnerOutcome.success,false);assert.equal(assessment.cleanupOptions.replaceExisting,false)
 assert.equal(jobs.softFailureRecruitmentRecovery,undefined);assert.equal(jobs.emptyOnlyRecruitmentRecovery,undefined)
})

for(const at of [0,1])test('rejected '+(at?'closing':'opening')+' HTML is retained before notice identity validation',async t=>{
 let calls=0;const changed=html.replace('<title>BaaziGames | No Games Available at the Moment</title>','<title>Unrelated publisher</title>');assert.notEqual(changed,html)
 t.mock.method(globalThis,'fetch',async()=>response(calls++===at?changed:html))
 let error;try{await createCatalogScraper(provider()).run({})}catch(value){error=value}
 assert.match(error.message,/identity/);assert.equal(calls,at+1)
 const docs=error.nativeCollectionEvidence.originalCorporateDocuments
 assert.equal(docs.length,at+1);assert.equal(docs[at].originalHTML,changed);assert.equal(docs[at].corporateIdentityQualified,false)
})

test('a synthetic new recruiting declaration is retained as unqualified navigation, never a company search guess',async t=>{
 const altered=html.replace('</body>','<a href="https://www.linkedin.com/company/synthetic-regression-only">Careers</a></body>')
 let calls=0;t.mock.method(globalThis,'fetch',async url=>{calls++;assert.equal(url,HOMEPAGE_URL);return response(altered)})
 const jobs=await run();assert.equal(calls,2);assert.equal(jobs.length,0)
 const declaration=jobs.nativeCollectionEvidence.declaredRecruitmentLinks[0]
 assert.equal(declaration.href,'https://www.linkedin.com/company/synthetic-regression-only');assert.equal(declaration.qualifiedRecruitmentAuthority,false)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})

for(const invoke of [run,options=>createBaaziGamesScraper().run(options)])test('source entry is timed before the supported fetchPage getter',async t=>{
 let mono=0,calls=0;t.mock.method(performance,'now',()=>mono);t.mock.method(globalThis,'fetch',async()=>{calls++;return response()})
 await assert.rejects(invoke({sourceTimeoutMs:10,get fetchPage(){mono=60;return undefined}}),{name:'TimeoutError'});assert.equal(calls,0)
})

for(const reason of [Object.freeze({caller:true}),null,0])test('opaque caller '+String(reason)+' remains owned during final signal cleanup',async t=>{
 const controller=new AbortController();let calls=0
 t.mock.method(globalThis,'fetch',async(url,init)=>{if(++calls===2)init.signal.addEventListener('abort',()=>controller.abort(reason),{once:true});return response()})
 await assert.rejects(run({signal:controller.signal}),error=>Object.is(error,reason));assert.equal(calls,2)
})

for(const status of [301,401,403,429])test('registered '+status+' is terminal before denied bytes or fallback reads',async t=>{
 let calls=0,readers=0,cancels=0
 t.mock.method(globalThis,'fetch',async()=>{calls++;const denied=Object.defineProperty(new Response(new ReadableStream({cancel(){cancels++}},{highWaterMark:0}),{status,headers:{'content-type':'text/html'}}),'url',{value:HOMEPAGE_URL});denied.body.getReader=()=>{readers++;throw Error('Denied bytes forbidden')};return denied})
 await assert.rejects(createCatalogScraper(provider()).run({}),error=>error.httpStatus===status||error.status===status)
 assert.equal(calls,1);assert.equal(readers,0);assert.equal(cancels,1)
})
