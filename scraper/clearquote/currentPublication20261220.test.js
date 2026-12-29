import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run,createClearQuoteScraper,HOMEPAGE_URL} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const packet=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-homepage20261220.json.gz',import.meta.url)))),html=Buffer.from(packet.bodyBase64,'base64').toString('utf8'),provider=()=>getScraperCatalog().find(p=>p.source==='clearquote')
const response=(body=html,status=200)=>Object.defineProperties(new Response(body,{status,headers:packet.headers}),{url:{value:HOMEPAGE_URL},redirected:{value:false}})

for(const registered of [false,true])test((registered?'registered':'public')+' default records genuine current homepage twice without guessed routes or a zero claim',async t=>{
 const reads=[];t.mock.method(globalThis,'fetch',async(url,init)=>{reads.push(url);assert.equal(url,HOMEPAGE_URL);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');return response()})
 const jobs=await(registered?createCatalogScraper(provider()).run({}):run())
 assert.deepEqual(reads,[HOMEPAGE_URL,HOMEPAGE_URL]);assert.equal(jobs.length,0)
 const audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs)
 assert.equal(audit.originalCorporateDocuments.length,2);assert.equal(audit.browserActivationVerified,false)
 for(const document of audit.originalCorporateDocuments){assert.equal(document.originalHTML,html);assert.equal(document.bodySHA256,packet.sha256)}
 assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.rawVacancyRecords,null)
 assert.equal(inventory.status,'coverage-gap');assert.equal(inventory.listingComplete,false);assert.equal(inventory.lifecycleCleanupAllowed,false);assert.equal(inventory.reportedTotal,null);assert.equal(inventory.indiaFacetCount,null)
 const assessment=assessSoftFailureAcquisition(provider(),jobs)
 assert.equal(assessment.runnerOutcome.success,false);assert.equal(assessment.runnerOutcome.partial,true);assert.equal(assessment.cleanupOptions.replaceExisting,false)
 assert.equal(jobs.emptyOnlyRecruitmentRecovery,undefined)
})

test('registered ClearQuote retains the reviewed publisher title with inventory held', async t => {
 const current = JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-homepage20261226.json.gz', import.meta.url))))
 const body = Buffer.from(current.bodyBase64, 'base64').toString('utf8')
 assert.equal(current.url, HOMEPAGE_URL)
 const requests = []
 t.mock.method(globalThis, 'fetch', async url => {
  assert.equal(url, HOMEPAGE_URL)
  requests.push(url)
  return Object.defineProperty(new Response(body, { status: current.status, headers: current.headers }), 'url', { value: current.responseUrl })
 })
 const jobs = await createCatalogScraper(provider()).run()
 assert.deepEqual(requests, [HOMEPAGE_URL, HOMEPAGE_URL])
 assert.equal(jobs.length, 0)
 assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
 const evidence = jobs.nativeCollectionEvidence
 assert.equal(evidence.closingIdentityMatched, true)
 assert.equal(evidence.companyGlobalTotal, null)
 assert.equal(evidence.companyIndiaTotal, null)
 assert.equal(evidence.rawVacancyRecords, null)
 assert.deepEqual(evidence.originalCorporateDocuments.map(doc => doc.bodySHA256), [current.sha256, current.sha256])
 assert.equal(assessSoftFailureAcquisition(provider(), jobs).cleanupOptions.replaceExisting, false)
})

for(const target of [0,1])test('changed '+(target?'closing':'opening')+' title is rejected with full fetched original retained',async t=>{
 let reads=0;const altered=html.replace(/(<title[^>]*>)[\s\S]*?(<\/title>)/,'$1Unrelated publisher$2');assert.notEqual(altered,html)
 t.mock.method(globalThis,'fetch',async()=>response(reads++===target?altered:html))
 let error;try{await createCatalogScraper(provider()).run({})}catch(value){error=value}
 assert.match(error.message,/identity/);assert.equal(reads,target+1)
 const docs=error.nativeCollectionEvidence.originalCorporateDocuments
 assert.equal(docs.length,target+1);assert.equal(docs[target].originalHTML,altered);assert.equal(docs[target].qualified,false)
})

test('new declared career link is retained as unqualified rather than guessed or claimed empty',async t=>{
 let reads=0;const altered=html.replace('</body>','<a href="/hiring-now">Careers and open roles</a></body>')
 t.mock.method(globalThis,'fetch',async url=>{reads++;assert.equal(url,HOMEPAGE_URL);return response(altered)})
 const jobs=await run();assert.equal(reads,2);assert.equal(jobs.length,0)
 assert(jobs.nativeCollectionEvidence.declaredRecruitmentLinks.some(link=>link.href==='https://clearquote.io/hiring-now'))
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})

for(const reason of [Object.freeze({caller:true}),null,0])test('caller exact reason '+String(reason)+' wins during entry and final cleanup',async t=>{
 const controller=new AbortController();let reads=0
 t.mock.method(globalThis,'fetch',async(url,init)=>{reads++;if(reads===2)init.signal.addEventListener('abort',()=>controller.abort(reason),{once:true});return response()})
 await assert.rejects(run({signal:controller.signal}),error=>Object.is(error,reason));assert.equal(reads,2)
})

for(const invoke of [run,options=>createClearQuoteScraper().run(options)])test('public entry budget includes supported fetchPage getter before GET',async t=>{
 let mono=0,reads=0;t.mock.method(performance,'now',()=>mono);t.mock.method(globalThis,'fetch',async()=>{reads++;return response()})
 await assert.rejects(invoke({sourceTimeoutMs:10,get fetchPage(){mono=60;return undefined}}),{name:'TimeoutError'});assert.equal(reads,0)
})

for(const status of [301,401,403,429])test('registered default status '+status+' stops before denied body and generic recovery',async t=>{
 let reads=0,readers=0,cancels=0
 t.mock.method(globalThis,'fetch',async()=>{reads++;const result=Object.defineProperty(new Response(new ReadableStream({cancel(){cancels++}},{highWaterMark:0}),{status,headers:{'content-type':'text/html'}}),'url',{value:HOMEPAGE_URL});result.body.getReader=()=>{readers++;throw Error('Denied body forbidden')};return result})
 await assert.rejects(createCatalogScraper(provider()).run({}),error=>error.httpStatus===status||error.status===status)
 assert.equal(reads,1);assert.equal(readers,0);assert.equal(cancels,1)
})

for(const country of ['India','United Kingdom'])test('a future '+country+' structured declaration remains raw and held, without invented role qualification',async t=>{
 const record={'@type':'JobPosting',identifier:{value:'synthetic-raw-retention-only'},title:'Synthetic regression role',description:'<p>Complete synthetic criteria remain preserved as authored; this is not a genuine observed vacancy.</p>',jobLocation:{address:{addressCountry:country}}}
 const altered=html.replace('</body>','<script type="application/ld+json">'+JSON.stringify(record)+'</script></body>')
 t.mock.method(globalThis,'fetch',async()=>response(altered))
 const jobs=await run();assert.equal(jobs.length,0)
 const declarations=jobs.nativeCollectionEvidence.unqualifiedStructuredVacancyDeclarations
 assert.equal(declarations.length,2)
 for(const declared of declarations){assert.deepEqual(declared.record,record);assert.equal(declared.qualified,false);assert.equal(declared.rawScript,JSON.stringify(record))}
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
