import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test from 'node:test'
import {runNativeEInfochips} from './nativeRun.js'
import {CORPORATE} from './nativeGuard.js'
import {classifyScraperError} from '../../scraper-support/utils/failureClassification.js'
import {canRecoverSoftRecruitmentFailure} from '../../scraper-support/utils/softFailureRecruitmentRecovery.js'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {withRetry,getRetryMetadata} from '../../scraper-support/utils/retry.js'

const captured=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/blocked-root-20261129.json.gz',import.meta.url))))

test('original denied corporate response retains HTTP403 and cannot authorize alternate recruitment recovery',async()=>{
 const body=Buffer.from(captured.bodyBase64,'base64')
 assert.equal(createHash('sha256').update(body).digest('hex'),'9135182119d0773316ccdad89d6920d60413afebe6f772e3f920018a4773fb4b')
 let calls=0
 await assert.rejects(runNativeEInfochips({timeoutMs:1000,fetchImpl:async url=>{
  calls++;assert.equal(url,CORPORATE)
  const response=new Response(body,{status:captured.status})
  Object.defineProperty(response,'url',{value:captured.finalUrl});return response
 }}),error=>{
  assert.equal(error.status,403);assert.equal(error.requestedUrl,CORPORATE);assert.equal(error.responseUrl,CORPORATE)
  assert.equal(error.abortRetries,true)
  assert.deepEqual(classifyScraperError(error),{softFailure:true,upstreamOutage:true,failureKind:'blocked_or_access_denied'})
  assert.equal(canRecoverSoftRecruitmentFailure(error),false)
  return true
 })
 assert.equal(calls,1)
})

for(const [status,failureKind]of [[202,'upstream_response_pending'],[503,'network_or_timeout']])test('native HTTP'+status+' preserves its unavailable classification before reading a body',async()=>{
 let reads=0
 await assert.rejects(runNativeEInfochips({timeoutMs:1000,fetchImpl:async url=>({status,url,text:async()=>{reads++;throw Error('body must not supply successful inventory')}})}),error=>{
  assert.equal(error.status,status);assert.equal(classifyScraperError(error).failureKind,failureKind)
  assert.equal(canRecoverSoftRecruitmentFailure(error),false);return true
 })
 assert.equal(reads,0)
})

test('successful status cannot conceal an unexpected final URL',async()=>{
 await assert.rejects(runNativeEInfochips({timeoutMs:1000,fetchImpl:async()=>({status:200,url:'https://other.example/',text:async()=>{throw Error('unqualified body')}})}),/final URL/i)
})

test('an HTTP200 access-challenge header remains a blocked failure',async()=>{
 await assert.rejects(runNativeEInfochips({timeoutMs:1000,fetchImpl:async url=>({status:200,url,headers:new Headers({'cf-mitigated':'challenge'}),text:async()=>{throw Error('challenge body')}})}),error=>{
  assert.equal(error.status,200);assert.equal(error.accessChallenge,true);assert.equal(canRecoverSoftRecruitmentFailure(error),false);return true
 })
})

test('caller cancellation retains the exact frozen reason over an arriving HTTP denial',async()=>{
 const controller=new AbortController(),reason=Object.freeze(Error('caller cancellation'))
 await assert.rejects(runNativeEInfochips({timeoutMs:1000,signal:controller.signal,fetchImpl:async url=>{
  controller.abort(reason);return{status:403,url}
 }}),error=>error===reason)
})

test('registered terminal denial makes one attempt and never invokes explicit alternate recovery',async t=>{
 t.mock.method(console,'warn',()=>{})
 const source=createCatalogScraper(getScraperCatalog().find(provider=>provider.source==='einfochips'))
 let calls=0,recoveryCalls=0
 await assert.rejects(withRetry(()=>source.run({timeoutMs:1000,
  fetchImpl:async()=>{
   calls++;const response=new Response(Buffer.from(captured.bodyBase64,'base64'),{status:captured.status})
   Object.defineProperty(response,'url',{value:captured.finalUrl});return response
  },
  softFailureRecovery:{fetchImpl:async()=>{recoveryCalls++;throw Error('alternate acquisition after denial')}},
 }),{attempts:4,baseDelayMs:0,label:'einfochips-http403'}),error=>{
  assert.equal(classifyScraperError(error).failureKind,'blocked_or_access_denied')
  assert.deepEqual(getRetryMetadata(error),{attemptsUsed:1,retries:0,retryDelayMs:0});return true
 })
 assert.equal(calls,1);assert.equal(recoveryCalls,0)
})
