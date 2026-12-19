import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const load=name=>JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/'+name,import.meta.url))))
const redirect=load('current-redirect-20261219.json.gz').originals[0]
const historical=load('current-retired-legacy-20261207.json.gz').originals
const legacy='https://smarthealthglobal.in/',canonical='https://shgtechnologies.com/'
// These are explicitly mixed-date regression controls, not a live acquisition.
const replay=(change=()=>{})=>{
 let reads=0
 const calls=[]
 return {calls,fetchImpl:async(url,init)=>{
  const index=reads++%4,original=index===0?redirect:historical[index]
  const row=index===0?{requestedURL:original.url,finalURL:original.finalUrl,status:original.status,headers:structuredClone(original.headers),bodyBase64:original.bodyBase64}:structuredClone(original)
  assert.equal(url,row.requestedURL);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
  calls.push(String(url));change(row,reads)
  return Object.defineProperties(new Response(Buffer.from(row.bodyBase64,'base64'),{status:row.status,headers:row.headers}),{url:{value:row.finalURL},redirected:{value:row.redirected===true}})
 }}
}

test('the genuine published 301 can reach only the configured canonical publisher and preserves unknown inventory',async()=>{
 const io=replay(),jobs=await run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),e=readInventoryEvidence(jobs),a=jobs.nativeCollectionEvidence
 assert.deepEqual(jobs,[]);assert.equal(io.calls.length,8);assert.equal(io.calls.filter(url=>url===canonical).length,2)
 assert.equal(e.reportedTotal,null);assert.equal(e.indiaFacetCount,null);assert.equal(e.listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(a.sourceScopeComplete,false);assert.equal(a.observedEmployerVacancyCount,null);assert.equal(a.companyIndiaTotal,null);assert.equal(a.companyGlobalTotal,null)
 assert.equal(a.legacyMigrationRedirectVerified,true);assert.equal(a.legacySiteUnavailable,false);assert.equal(a.fullNativeClosingEqual,true)
 assert.equal(a.originalModels.opening.originals[0].status,301);assert.equal(a.originalModels.opening.originals[0].location,'https://shgtechnologies.com')
 assert.equal(a.originalModels.opening.originals[0].body,Buffer.from(redirect.bodyBase64,'base64').toString())
})

for(const [name,change]of [
 ['foreign target',r=>{r.headers.location='https://other.example/'}],
 ['unobserved trailing slash',r=>{r.headers.location=canonical}],
 ['relative target',r=>{r.headers.location='/'}],
 ['insecure target',r=>{r.headers.location='http://shgtechnologies.com'}],
 ['credential target',r=>{r.headers.location='https://person@shgtechnologies.com'}],
 ['fragment target',r=>{r.headers.location='https://shgtechnologies.com#careers'}],
 ['missing target',r=>{delete r.headers.location}],
 ['different redirect status',r=>{r.status=302}],
 ['foreign physical response',r=>{r.finalURL='https://other.example/'}],
 ['automatically followed response',r=>{r.redirected=true}],
 ['wrong redirect MIME',r=>{r.headers['content-type']='application/json'}],
 ['invalid redirect UTF8',r=>{r.bodyBase64=Buffer.from([0xc3,0x28]).toString('base64')}],
])test('the declared handoff does not admit '+name,async()=>{
 const io=replay((row,n)=>{if(n===1)change(row)})
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}));assert.deepEqual(io.calls,[legacy])
})

for(const [status,headers]of [[401,{}],[403,{}],[429,{}],[301,{'cf-mitigated':'challenge'}]])test('observed '+status+' access rejection stops the redirect path',async()=>{
 const io=replay((row,n)=>{if(n===1){row.status=status;Object.assign(row.headers,headers)}})
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),error=>error.status===status&&error.failureKind==='blocked_or_access_denied')
 assert.deepEqual(io.calls,[legacy])
})

test('a failed canonical publisher still stops after the admitted migration response',async()=>{
 const io=replay((row,n)=>{if(n===2)row.status=403})
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),error=>error.status===403&&error.requestedUrl===canonical)
 assert.deepEqual(io.calls,[legacy,canonical])
})

test('caller cancellation during redirect admission prevents canonical navigation',async()=>{
 const caller=new AbortController(),reason=Object.freeze({owner:'observed-migration'}),io=replay((_row,n)=>{if(n===1)caller.abort(reason)})
 await assert.rejects(run({signal:caller.signal,fetchImpl:io.fetchImpl,requestIntervalMs:0}),error=>error===reason);assert.deepEqual(io.calls,[legacy])
})

test('a forged redirect-shaped transport exception is not observed authority',async()=>{
 const reason=Object.assign(Error('no native response'),{status:301,requestedUrl:legacy,responseUrl:legacy,location:'https://shgtechnologies.com'})
 const io=replay((_row,n)=>{if(n===1)throw reason})
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),error=>error===reason);assert.deepEqual(io.calls,[legacy])
})

test('a different closing redirect is held before a second canonical visit',async()=>{
 const io=replay((row,n)=>{if(n===5)row.headers.location='https://elsewhere.example/'})
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}));assert.equal(io.calls.length,5)
})

test('raw redirect body differences remain visible and never support cleanup',async()=>{
 const io=replay((row,n)=>{if(n===5)row.bodyBase64=Buffer.from(Buffer.from(row.bodyBase64,'base64').toString()+'<!-- changed -->').toString('base64')})
 const jobs=await run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),a=jobs.nativeCollectionEvidence
 assert.equal(io.calls.length,8);assert.equal(a.fullNativeClosingEqual,false);assert.equal(a.canonicalNativeClosingEqual,true);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.ok(a.holds.includes('whole-raw-corporate-publisher-opening-closing-unequal-no-fields-excluded'))
})
