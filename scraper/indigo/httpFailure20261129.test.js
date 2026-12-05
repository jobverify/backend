import assert from 'node:assert/strict'
import test from 'node:test'
import {runNativeIndigo} from './nativeRun.js'
import {CORPORATE} from './nativeContract.js'
import {classifyScraperError} from '../../scraper-support/utils/failureClassification.js'
import {canRecoverSoftRecruitmentFailure} from '../../scraper-support/utils/softFailureRecruitmentRecovery.js'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {withRetry,getRetryMetadata} from '../../scraper-support/utils/retry.js'

for(const [status,failureKind]of [[403,'blocked_or_access_denied'],[202,'upstream_response_pending'],[503,'network_or_timeout']])test('native HTTP'+status+' retains its unavailable classification and cannot authorize alternate recovery',async()=>{
 let calls=0,reads=0,cancels=0
 await assert.rejects(runNativeIndigo({timeoutMs:1000,fetchImpl:async url=>{
  calls++;assert.equal(url,CORPORATE)
  return{status,url,body:{cancel:()=>{cancels++}},text:async()=>{reads++;throw Error('unavailable body')}}
 }}),error=>{
  assert.equal(error.status,status);assert.equal(error.requestedUrl,CORPORATE);assert.equal(error.responseUrl,CORPORATE)
  assert.deepEqual(classifyScraperError(error),{softFailure:true,upstreamOutage:true,failureKind})
  assert.equal(canRecoverSoftRecruitmentFailure(error),false);return true
 })
 assert.equal(calls,1);assert.equal(reads,0);assert.equal(cancels,1)
})

test('successful status cannot conceal an unexpected final URL',async()=>{
 await assert.rejects(runNativeIndigo({timeoutMs:1000,fetchImpl:async()=>({status:200,url:'https://other.example/',text:async()=>{throw Error('unqualified body')}})}),/URL/i)
})

test('an HTTP200 access-challenge header remains a blocked failure',async()=>{
 await assert.rejects(runNativeIndigo({timeoutMs:1000,fetchImpl:async url=>({status:200,url,headers:new Headers({'x-amzn-waf-action':'challenge'}),text:async()=>{throw Error('challenge body')}})}),error=>{
  assert.equal(error.status,200);assert.equal(error.accessChallenge,true);assert.equal(canRecoverSoftRecruitmentFailure(error),false);return true
 })
})

test('caller cancellation retains the exact frozen reason over an arriving HTTP denial',async()=>{
 const controller=new AbortController(),reason=Object.freeze(Error('caller cancellation'))
 await assert.rejects(runNativeIndigo({timeoutMs:1000,signal:controller.signal,fetchImpl:async url=>{
  controller.abort(reason);return{status:403,url}
 }}),error=>error===reason)
})

test('registered terminal denial makes one attempt and never invokes explicit alternate recovery',async t=>{
 t.mock.method(console,'warn',()=>{})
 const source=createCatalogScraper(getScraperCatalog().find(provider=>provider.source==='indigo'))
 let calls=0,recoveryCalls=0
 await assert.rejects(withRetry(()=>source.run({timeoutMs:1000,
  fetchImpl:async url=>{calls++;return{status:403,url}},
  softFailureRecovery:{fetchImpl:async()=>{recoveryCalls++;throw Error('alternate acquisition after denial')}},
 }),{attempts:4,baseDelayMs:0,label:'indigo-http403'}),error=>{
  assert.equal(classifyScraperError(error).failureKind,'blocked_or_access_denied')
  assert.deepEqual(getRetryMetadata(error),{attemptsUsed:1,retries:0,retryDelayMs:0});return true
 })
 assert.equal(calls,1);assert.equal(recoveryCalls,0)
})
