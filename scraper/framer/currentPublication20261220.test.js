import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'

const {packets}=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-public-roles-20261220.json.gz',import.meta.url))))
const home='https://www.framer.com/careers/',first=home+'senior-backend-engineer',provider=()=>getScraperCatalog().find(p=>p.source==='framer')
function fixture({india=false,transform=b=>b,denyAt,signal,onRequest,options={},registered=false}={}){
 const calls=[],counts=new Map(),fetchImpl=async(url,init)=>{calls.push(url);const count=(counts.get(url)||0)+1;counts.set(url,count);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');const p=packets.find(p=>p.url===url);assert(p,'Only configured and literal role URLs');let text=Buffer.from(p.bodyBase64,'base64').toString();if(india&&(url===home||url===first))text=text.replace('>Remote</p>','>India</p>');text=transform(text,url,count);onRequest?.(url,init,calls.length);const r=new Response(text,{status:denyAt===url?403:200,headers:p.headers});return Object.defineProperty(r,'url',{value:url})}
 return{calls,promise:(registered?createCatalogScraper(provider()).run:run)({signal,requestIntervalMs:0,fetchImpl,...options})}
}
test('current Framer retains all nine full native observations with honest unknown country and no invented date',async()=>{
 const f=fixture(),jobs=await f.promise,a=jobs.nativeCollectionEvidence;assert.equal(jobs.length,0);assert.equal(f.calls.length,11);assert.equal(a.records.length,9);assert.equal(a.observedRecordCount,9);assert.equal(a.holds.filter(h=>h.reason==='country-unknown').length,9);assert(a.records.every(r=>r.sourceDescription.length>1000&&r.description.length>1000&&r.country===null&&r.postingDate===null&&r.closingDate===null));assert.equal(a.publicInventoryComplete,true);assert.equal(a.sourceScopeComplete,false);assert.equal(a.companyGlobalTotal,null);assert.equal(a.companyIndiaTotal,null);assert.equal(a.lifecycleCleanupAllowed,false);assert.equal(readInventoryEvidence(jobs).listingComplete,true);assert.equal(readSourceObservationEvidence(jobs,'framer').observedVacancyCount,9);const assessment=assessSoftFailureAcquisition(provider(),jobs);assert.equal(assessment.runnerOutcome.partial,true);assert.equal(assessment.cleanupOptions.replaceExisting,false)
})
test('registered Framer uses current authoritative source without stale generic recovery',async()=>{
 const f=fixture({registered:true}),jobs=await f.promise;assert.equal(provider().authoritativeCurrentPublication,true);assert.equal(jobs.length,0);assert.equal(f.calls.length,11);assert.equal(jobs.nativeCollectionEvidence.records.length,9)
})
test('explicit matching native India labels can qualify full criteria independently of absent application link or date',async()=>{
 const f=fixture({india:true}),jobs=await f.promise;assert.equal(jobs.length,1);assert.equal(jobs[0].jobId,'senior-backend-engineer');assert.equal(jobs[0].country,'India');assert.equal(jobs[0].sourceDetailComplete,true);assert.equal(jobs[0].postingDate,null);assert.equal(jobs[0].closingDate,null);assert.equal(jobs[0].applyUrl,null);assert.equal(jobs.nativeCollectionEvidence.records.length,9)
})
test('rejected native role identity retains its entire fetched HTML and healthy siblings',async()=>{
 const f=fixture({transform:(b,u)=>u===first?b.replace('property="og:site_name" content="Framer"','property="og:site_name" content="Other Employer"'):b}),jobs=await f.promise,a=jobs.nativeCollectionEvidence;assert.equal(a.records.length,8);assert.equal(a.details.length,9);assert(a.details[0].text.includes('Other Employer'));assert.match(a.details[0].qualificationError,/identity/);assert.equal(a.records.filter(r=>r.jobId!=='senior-backend-engineer').length,8)
})
test('closing same-count location change holds the affected India role and listing scope',async()=>{
 const f=fixture({india:true,transform:(b,u,count)=>u===home&&count===2?b.replace('>India</p>','>United States</p>'):b}),jobs=await f.promise;assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(jobs.nativeCollectionEvidence.records.length,9)
})
test('hidden full criteria is held per role while original HTML remains retained',async()=>{
 const f=fixture({india:true,transform:(b,u)=>u===first?b.replace('data-framer-name="Content"','hidden data-framer-name="Content"'):b}),jobs=await f.promise;assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.records.length,8);assert(jobs.nativeCollectionEvidence.details[0].text.includes('hidden data-framer-name="Content"'))
})
test('unread mandatory criteria media holds the target without losing other observations',async()=>{
 const f=fixture({india:true,transform:(b,u)=>u===first?b.replace('What you’ll bring','What you’ll bring</h3><img src="https://foreign.invalid/mandatory-criteria.png"><h3>'):b}),jobs=await f.promise;assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.records.length,8)
})
test('known native denial stops once without acquiring its entity',async()=>{
 let reads=0,calls=0;const original=packets[0];await assert.rejects(run({requestIntervalMs:0,fetchImpl:async url=>{calls++;if(url===home)return Object.defineProperty(new Response(Buffer.from(original.bodyBase64,'base64'),{headers:original.headers}),'url',{value:url});return Object.defineProperties(new Response('denied',{status:429}),{url:{value:url},body:{value:{cancel:async()=>{},getReader(){reads++;throw Error('Denied entity must not be acquired')}}}})}}),error=>error.status===429||error.httpStatus===429);assert.equal(calls,2);assert.equal(reads,0)
})
test('entry source budget includes supported getter work before any native GET',async()=>{
 let reads=0,later=0;const options={get sourceTimeoutMs(){const start=performance.now();while(performance.now()-start<30){/* Synchronous option capture cost. */}return 10},get now(){later++;return()=>new Date()},fetchImpl:async()=>{reads++;throw Error('No network')}};await assert.rejects(run(options),{name:'TimeoutError'});assert.equal(reads,0);assert.equal(later,0)
})
test('final source cleanup preserves exact opaque caller reason',async()=>{
 for(const reason of [Object.freeze({caller:true}),null,0]){const controller=new AbortController(),f=fixture({signal:controller.signal,onRequest:(_u,init,n)=>{if(n===11)init.signal.addEventListener('abort',()=>controller.abort(reason),{once:true})}});await assert.rejects(f.promise,error=>Object.is(error,reason))}
})
test('already aborted caller is observed before secondary options',async()=>{
 const controller=new AbortController(),reason=Object.freeze({stop:true});controller.abort(reason);let getters=0;await assert.rejects(run({signal:controller.signal,get now(){getters++;throw Error('secondary')}}),error=>error===reason);assert.equal(getters,0)
})
test('mandatory linked encoded PDF criteria are held with full raw retention',async()=>{
 const f=fixture({india:true,transform:(b,u)=>u===first?b.replace('What you’ll bring','What you’ll bring</h3><p>Additional mandatory job requirements are in <a href="https://foreign.invalid/requirements%2Epdf">the attached document</a>.</p><h3>'):b}),jobs=await f.promise;assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.records.length,8);assert(jobs.nativeCollectionEvidence.details[0].text.includes('requirements%2Epdf'))
})
test('informational linked PDF does not invalidate otherwise complete criteria',async()=>{
 const f=fixture({india:true,transform:(b,u)=>u===first?b.replace('What you’ll bring','What you’ll bring</h3><p>For company background, <a href="https://foreign.invalid/company%2Epdf">read our company report</a>.</p><h3>'):b}),jobs=await f.promise;assert.equal(jobs.length,1);assert.equal(jobs.nativeCollectionEvidence.records.length,9)
})
test('a two-letter generic location label is not typed India country evidence',async()=>{
 const f=fixture({india:true,transform:(b,u)=>u===home||u===first?b.replace('>India</p>','>IN</p>'):b}),jobs=await f.promise;assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.holds.filter(h=>h.reason==='country-unknown').length,9)
})
