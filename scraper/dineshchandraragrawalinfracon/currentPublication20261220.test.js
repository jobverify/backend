import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run,createDineshchandraRAgrawalInfraconScraper} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-declared20261220.json.gz',import.meta.url)))),CAREERS='https://www.draipl.com/careers.html',CONTACT='https://www.draipl.com/contact?tab=careers',html=Buffer.from(fixture.contact.bodyBase64,'base64').toString('utf8'),provider=()=>getScraperCatalog().find(p=>p.source==='dineshchandraragrawalinfracon')
const response=(url,{body=html,status=url===CAREERS?308:200,headers=url===CAREERS?fixture.configured.headers:fixture.contact.headers}={})=>Object.defineProperties(new Response(status===308?null:body,{status,headers}),{url:{value:url},redirected:{value:false}})
const invoke=[['public',run],['factory',options=>createDineshchandraRAgrawalInfraconScraper().run(options)],['registered',options=>createCatalogScraper(provider()).run(options)]]
for(const[name,execute]of invoke)test(name+' current default follows only genuine configured308 declaration and retains full opening/closing originals as held',async t=>{
 const reads=[];t.mock.method(globalThis,'fetch',async(url,init)=>{reads.push(url);assert.ok([CAREERS,CONTACT].includes(url),'Only configured/declaration routes');assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');return response(url)})
 const jobs=await execute({});assert.deepEqual(reads,[CAREERS,CONTACT,CAREERS,CONTACT]);assert.equal(jobs.length,0)
 const a=jobs.nativeCollectionEvidence;assert.equal(a.rawNativeDocuments.length,2);assert(a.rawNativeDocuments.every(d=>d.originalHTML===html&&d.bodySHA256===fixture.contact.sha256&&d.qualified===true));assert.equal(a.closingIdentityMatched,true);assert.equal(a.browserActivationVerified,false);assert.equal(a.companyInventoryQualified,false);assert.equal(a.companyIndiaTotal,null);assert.equal(a.rawVacancyRecords,null);assert.equal(a.receipts.length,4);assert.equal(a.receipts[0].bodyNotRead,true);assert.equal(a.receipts[0].bodyComplete,false)
 const inventory=readInventoryEvidence(jobs);assert.equal(inventory.status,'coverage-gap');assert.equal(inventory.listingComplete,false);assert.equal(inventory.lifecycleCleanupAllowed,false);const assessment=assessSoftFailureAcquisition(provider(),jobs);assert.equal(assessment.runnerOutcome.success,false);assert.equal(assessment.cleanupOptions.replaceExisting,false);assert.equal(jobs.emptyOnlyRecruitmentRecovery,undefined)
})
for(const target of [0,1])test('changed '+(target?'closing':'opening')+' complete authored context holds original without admitting unreviewed jobs',async()=>{
 let documents=0,reads=0,error;const changed=html.replace('</body>','<p>New unreviewed vacancy: Software Engineer, India.</p></body>');assert.notEqual(changed,html)
 try{await run({requestIntervalMs:0,fetchImpl:async url=>{reads++;if(url===CAREERS)return response(url);return response(url,{body:documents++===target?changed:html})}})}catch(e){error=e}
 assert.match(error?.message??'',/reviewed|context/);assert.equal(reads,(target+1)*2);const d=error.nativeCollectionEvidence.rawNativeDocuments;assert.equal(d.length,target+1);assert.equal(d[target].originalHTML,changed);assert.equal(d[target].qualified,false);assert.equal(error.lifecycleCleanupAllowed,false)
})
test('different redirect declaration is rejected with original physical status and headers, with no destination read',async()=>{
 let reads=0,error;try{await run({requestIntervalMs:0,fetchImpl:async url=>{reads++;return response(url,{headers:{'content-type':'text/html',location:'https://unrelated.invalid/jobs'}})}})}catch(e){error=e}
 assert.equal(reads,1);assert.match(error?.message??'',/redirect/);const r=error.nativeCollectionEvidence.receipts[0];assert.equal(r.status,308);assert.equal(r.headers.location,'https://unrelated.invalid/jobs');assert.equal(error.lifecycleCleanupAllowed,false)
})
for(const status of[401,403,429])test('registered default physical '+status+' is terminal without entity read or recovery',async t=>{
 let reads=0,readers=0,cancels=0;t.mock.method(globalThis,'fetch',async url=>{reads++;const r=Object.defineProperty(new Response(new ReadableStream({cancel(){cancels++}},{highWaterMark:0}),{status,headers:{'content-type':'text/html'}}),'url',{value:url});r.body.getReader=()=>{readers++;throw Error('Denied entity forbidden')};return r})
 let error;try{await createCatalogScraper(provider()).run({})}catch(e){error=e}assert.equal(error?.httpStatus??error?.status,status);assert.equal(reads,1);assert.equal(readers,0);assert.equal(cancels,1);assert.equal(error.nativeCollectionEvidence.receipts[0].status,status);assert.equal(error.lifecycleCleanupAllowed,false)
})
test('source entry expires before effectful callback getter can begin a physical request',async t=>{
 let mono=0,reads=0;t.mock.method(performance,'now',()=>mono);t.mock.method(globalThis,'fetch',async()=>{reads++;throw Error('No request after source expiry')})
 await assert.rejects(run({sourceTimeoutMs:10,get fetchText(){mono=20;return undefined}}),{name:'TimeoutError'});assert.equal(reads,0)
})
for(const reason of[Object.freeze({caller:true}),null,0])test('caller exact '+String(reason)+' wins after effectful callback getter before dispatch',async()=>{
 const c=new AbortController();let callbackReads=0
 await assert.rejects(run({signal:c.signal,get fetchText(){callbackReads++;c.abort(reason);return undefined},get fetchImpl(){throw Error('Secondary getter must not run')}}),e=>Object.is(e,reason));assert.equal(callbackReads,1)
})
test('mixed historical body and current full-response transports reject rather than silently choose authority',async()=>{
 let reads=0;await assert.rejects(run({fetchText:async()=>{reads++;throw Error('Historical callback must not be invoked')},fetchImpl:async()=>{reads++;throw Error('Current callback must not be invoked')}}),/mixed|combine/);assert.equal(reads,0)
})
