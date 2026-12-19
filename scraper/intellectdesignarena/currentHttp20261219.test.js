import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {performance} from 'node:perf_hooks'
import {run} from './script.js'
import {sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-public-20261219.json.gz',import.meta.url))))
const response=p=>Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
const transport=change=>{const calls=[];return{calls,fetchImpl:async(url,init)=>{calls.push({url,init});const p=structuredClone(fixture.packets[(calls.length-1)%12].packet);assert.equal(url,p.url);return change?.(p,calls.length)??response(p)}}}
for(const status of [401,403,429])test('physical denied status '+status+' survives unreadable entity and rejected disposal',async()=>{
 let reads=0,cancels=0;const io=transport((p,n)=>n===2?{status,url:p.finalUrl,headers:new Headers({'content-type':'text/html'}),body:{cancel(){cancels++;return Promise.reject(Error('denied disposal'))},getReader(){reads++;throw Error('denied entity must not be read')}}}:null)
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),e=>e.status===status&&e.failureKind==='blocked_or_access_denied');assert.equal(io.calls.length,2);assert.equal(reads,0);assert.equal(cancels,1)
})
test('foreign original response URL remains a hard identity failure',async()=>{
 const io=transport((p,n)=>n===2?Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:200,headers:p.headers}),'url',{value:'https://example.org/'}):null)
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),e=>e.failureKind==='parser_or_contract_error'&&e.softFailure===false);assert.equal(io.calls.length,2)
})
for(const maxRequests of [1,3,12,23])test('caller request cap '+maxRequests+' cannot produce an unqualified empty success',async()=>{
 const io=transport();await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0,maxRequests}),/excessive native read/);assert.equal(io.calls.length,maxRequests)
})
test('synchronous transport work cannot evade source elapsed deadline',async()=>{
 const io=transport(()=>{const until=performance.now()+50;while(performance.now()<until){/* Timer delivery is deliberately blocked. */}})
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0,sourceTimeoutMs:10}),e=>e.name==='TimeoutError');assert.equal(io.calls.length,1)
})
test('duplicate native JSON keys stop before another public request',async()=>{
 const io=transport((p,n)=>{if(n===12)p.bodyBase64=Buffer.from(Buffer.from(p.bodyBase64,'base64').toString().replace('{','{"IsValid":true,')).toString('base64')})
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/duplicate native JSON/);assert.equal(io.calls.length,12)
})
test('another tenant in current employer handoff cannot authorize a native listing',async()=>{
 const io=transport((p,n)=>{if(n===4)p.bodyBase64=Buffer.from(Buffer.from(p.bodyBase64,'base64').toString().replace('CompanyID=INTELLECT','CompanyID=OTHER')).toString('base64')})
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/profile/);assert.equal(io.calls.length,4)
})
test('unreviewed nonempty native fields are retained whole as held rows without invented country, criteria or vacancy IDs',async()=>{
 const raw={JOB_REQUEST_CODE:'synthetic-native-control',FUNCTION_NAME:'Unreviewed role',LOCATION_ID:'Unresolved location',POSTED_ON:'unreviewed',extraNativeField:{preserve:true}}
 const io=transport((p,n)=>{if(n%12===0){const value=JSON.parse(Buffer.from(p.bodyBase64,'base64'));value.Data[0].VacancyInformation=[raw];p.bodyBase64=Buffer.from(JSON.stringify(value)).toString('base64')}})
 const jobs=await run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),audit=jobs.nativeCollectionEvidence;assert.equal(jobs.length,0);assert.equal(io.calls.length,24);assert.deepEqual(audit.nativeRows,[raw]);assert.equal(audit.observedRecordCount,1);assert.equal(audit.qualifiedVacancies,0);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.sourceScopeComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('unknown native invalid result is a contract hold rather than an invented access denial',async()=>{
 const io=transport((p,n)=>{if(n===12){const value=JSON.parse(Buffer.from(p.bodyBase64,'base64'));value.IsValid=false;value.ErrorMessage='UNREVIEWED_RESULT';p.bodyBase64=Buffer.from(JSON.stringify(value)).toString('base64')}})
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),e=>e.failureKind==='parser_or_contract_error');assert.equal(io.calls.length,12)
})

test('same-count unreviewed native membership change still rejects full closing cohort',async()=>{
 const io=transport((p,n)=>{if(n%12===0){const value=JSON.parse(Buffer.from(p.bodyBase64,'base64'));value.Data[0].VacancyInformation=[{JOB_REQUEST_CODE:n===12?'synthetic-opening':'synthetic-closing',FUNCTION_NAME:'Unreviewed role'}];p.bodyBase64=Buffer.from(JSON.stringify(value)).toString('base64')}})
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/closing/);assert.equal(io.calls.length,24)
})
