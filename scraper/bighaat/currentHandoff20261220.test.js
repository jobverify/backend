import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run,createBigHaatScraper} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const CAREERS='https://corporate.bighaat.com/careers/',CHANNEL='https://www.linkedin.com/company/bighaat-india/jobs/',PROFILE='https://in.linkedin.com/company/bighaat-india'
const packets=['careers','redirect','profile'].map(name=>JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-'+name+'-20261220.json.gz',import.meta.url)))))
const html=i=>Buffer.from(packets[i].bodyBase64,'base64').toString('utf8'),expected=[CAREERS,CHANNEL,PROFILE,CAREERS],provider=()=>getScraperCatalog().find(row=>row.source==='bighaat')
function harness({mutate}={}){const calls=[],cancels=[];return{calls,cancels,fetch:async(url,init)=>{
 const index=calls.length,p=structuredClone(packets[[0,1,2,0][index]]);assert(p,'No undeclared follow-up');assert.equal(String(url),expected[index]);calls.push({url:String(url),init})
 assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
 mutate?.(p,index);const response=Object.defineProperties(new Response(p.bodyNotRead?null:Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),{url:{value:p.url},redirected:{value:false}})
 if(p.bodyNotRead){Object.defineProperty(response,'body',{value:{cancel:async()=>{cancels.push(index)},getReader(){throw Error('Redirect/denial entity must remain unread')}}});response.text=async()=>{throw Error('Redirect/denial text must remain unread')}}
 return response
}}}
const invoke=async(h,options={})=>run({fetchImpl:h.fetch,requestIntervalMs:0,...options})

for(const registered of[false,true])test((registered?'registered':'factory')+' default follows only the literal redirect and retains an incomplete hiring observation',async t=>{
 const h=harness();t.mock.method(globalThis,'fetch',h.fetch);const jobs=await(registered?createCatalogScraper(provider()).run({}):createBigHaatScraper().run())
 assert.equal(h.calls.length,4);assert.deepEqual(h.cancels,[1]);assert.equal(jobs.length,0)
 const a=jobs.nativeCollectionEvidence,e=readInventoryEvidence(jobs);assert.equal(a.originalDocuments.length,4);assert.equal(a.originalDocuments[0].originalHTML,html(0));assert.equal(a.originalDocuments[2].originalHTML,html(2));assert.equal(a.originalDocuments[1].bodyNotRead,true)
 assert.equal(a.rawVacancyRecords,null);assert.equal(a.companyIndiaTotal,null);assert.equal(a.companyGlobalTotal,null);assert.equal(a.browserActivationVerified,false);assert.equal(a.closingCareerDeclarationMatched,true)
 assert.equal(e.status,'coverage-gap');assert.equal(e.listingComplete,false);assert.equal(e.reportedTotal,null);assert.equal(e.indiaFacetCount,null)
 const result=assessSoftFailureAcquisition(provider(),jobs);assert.equal(result.runnerOutcome.success,false);assert.equal(result.runnerOutcome.partial,true);assert.equal(result.cleanupOptions.replaceExisting,false)
 assert.equal(jobs.softFailureRecruitmentRecovery,undefined)
})

for(const at of[0,3])test('rejected '+(at?'closing':'opening')+' careers identity retains the original page',async()=>{
 const changed=html(0).replace('Careers at BigHaat | Join India', 'Unrelated company | Join India');assert.notEqual(changed,html(0))
 const h=harness({mutate(p,i){if(i===at)p.bodyBase64=Buffer.from(changed).toString('base64')}})
 await assert.rejects(invoke(h),error=>{assert.match(error.message,/identity/);assert.equal(error.nativeCollectionEvidence.originalDocuments.at(-1).originalHTML,changed);return true});assert.equal(h.calls.length,at+1)
})

test('a different declared employer target is retained and stops before any external request',async()=>{
 const changed=html(0).replace(CHANNEL,'https://www.linkedin.com/company/other/jobs/'),h=harness({mutate(p,i){if(i===0)p.bodyBase64=Buffer.from(changed).toString('base64')}})
 await assert.rejects(invoke(h),e=>{assert.match(e.message,/declaration/);assert.equal(e.nativeCollectionEvidence.originalDocuments[0].originalHTML,changed);return true});assert.equal(h.calls.length,1)
})

test('changed redirect location remains unread and does not request the old profile',async()=>{
 const h=harness({mutate(p,i){if(i===1)p.headers.location='https://unrelated.invalid/'}})
 await assert.rejects(invoke(h),/redirect changed/);assert.equal(h.calls.length,2);assert.deepEqual(h.cancels,[1])
})

for(const status of[403,429])test('own '+status+' at the declared channel is unread and terminal',async()=>{
 const h=harness({mutate(p,i){if(i===1){p.status=status;delete p.headers.location}}})
 await assert.rejects(invoke(h),e=>{assert.equal(e.httpStatus??e.status,status);assert.equal(e.lifecycleCleanupAllowed,false);assert.equal(e.nativeCollectionEvidence.originalDocuments[0].originalHTML,html(0));return true});assert.equal(h.calls.length,2);assert.deepEqual(h.cancels,[1])
})

test('generic profile job counts and a synthetic search link remain unqualified navigation',async()=>{
 const changed=html(2).replace('</body>','<a href="https://www.linkedin.com/jobs/search?f_C=999999&amp;location=India">Synthetic employer search</a></body>'),h=harness({mutate(p,i){if(i===2)p.bodyBase64=Buffer.from(changed).toString('base64')}})
 const jobs=await invoke(h);assert.equal(h.calls.length,4);assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.rawVacancyRecords,null)
 const links=jobs.nativeCollectionEvidence.profileNavigation;assert(links.some(link=>link.href.includes('f_C=999999')&&link.qualifiedRecruitmentAuthority===false));assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,null)
})

for(const reason of[null,0,Object.freeze({caller:'opaque'})])test('caller reason remains exact during supported option access ('+typeof reason+')',async()=>{
 const controller=new AbortController(),h=harness();let caught=false
 try{await run({signal:controller.signal,get fetchText(){controller.abort(reason);return undefined},fetchImpl:h.fetch,requestIntervalMs:0})}catch(error){caught=true;assert.equal(error,reason)}
 assert(caught);assert.equal(h.calls.length,0)
})

test('public factory budget starts before a fetchText option getter',async t=>{
 let clock=0;const h=harness();t.mock.method(performance,'now',()=>clock)
 await assert.rejects(createBigHaatScraper().run({sourceTimeoutMs:100,get fetchText(){clock=101;return undefined},fetchImpl:h.fetch,requestIntervalMs:0}),e=>e.name==='TimeoutError');assert.equal(h.calls.length,0)
})

test('explicit legacy corporate callback retains original HTML and cannot prove zero vacancies',async()=>{
 const legacy='<html><head><title>Careers | Bighaat</title><link rel="canonical" href="'+CAREERS+'"></head><body><main><h1>Join BigHaat</h1><p>How about applying your experience and knowledge</p></main></body></html>'
 const jobs=await run({fetchText:async()=>legacy});assert.equal(jobs.nativeCollectionEvidence.originalDocuments[0].originalHTML,legacy);assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(readInventoryEvidence(jobs).reportedTotal,null)
})
