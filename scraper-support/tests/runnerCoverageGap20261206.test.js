import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {classifyScraperError,applyRetryPolicyToScraperError} from '../runner.js'
import {withRetry,getRetryMetadata} from '../utils/retry.js'
import {runCurrentValutico} from '../../scraper/valuticoindia/currentNative20261121.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('../../scraper/valuticoindia/fixtures/current-empty-20261206.json.gz',import.meta.url))))
const coverage={softFailure:true,upstreamOutage:false,failureKind:'coverage_gap'}

test('the actual Valutico empty-container hold survives runner classification and stops after one attempt',async()=>{
 let attempts=0;const requests=[]
 await assert.rejects(withRetry(async()=>{
  attempts++
  try{return await runCurrentValutico({requestIntervalMs:0,fetchImpl:async(url,init)=>{
   requests.push(url);assert.equal(init.method,'GET');assert.equal(init.credentials,'omit')
   const p=fixture.responses.find(p=>p.url===url);assert.ok(p,'Only retained current corporate reads')
   return Object.defineProperty(new Response(Buffer.from(p.rawBodyBase64,'base64'),{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
  }})}catch(error){throw applyRetryPolicyToScraperError(error)}
 },{attempts:4,baseDelayMs:0,label:'valutico-coverage'}),error=>{
  assert.deepEqual(classifyScraperError(error),coverage)
  assert.equal(error.abortRetries,true);assert.equal(error.code,'VALUTICO_CURRENT_HOLD')
  assert.match(error.message,/No observed own current vacancy cards/)
  assert.equal(error.cause.nativeCollectionEvidence.sourceScopeComplete,false)
  assert.equal(error.cause.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
  assert.equal(error.cause.nativeCollectionEvidence.companyIndiaTotal,null)
  assert.deepEqual(getRetryMetadata(error),{attemptsUsed:1,retries:0,retryDelayMs:0})
  return true
 })
 assert.equal(attempts,1);assert.deepEqual(requests,fixture.responses.map(p=>p.url))
})

test('a typed coverage gap takes precedence over incidental parser/network words in source content',()=>{
 for(const message of ['No observed own current vacancy cards; unknown inventory','Network Engineer role has an undefined location','Verified public data changed']){
  const error=Object.assign(new Error(message),{failureKind:'coverage_gap'})
  assert.deepEqual(classifyScraperError(error),coverage)
  assert.equal(applyRetryPolicyToScraperError(error).abortRetries,true)
 }
})

test('an immutable coverage error retains its original audit and lifecycle restrictions',()=>{
 const audit=Object.freeze({source:'native-source',sourceScopeComplete:false,lifecycleCleanupAllowed:false})
 const original=Object.freeze(Object.assign(new Error('Unknown current inventory'),{
  failureKind:'coverage_gap',nativeCollectionEvidence:audit,sourceScopeComplete:false,lifecycleCleanupAllowed:false,
 }))
 const policy=applyRetryPolicyToScraperError(original)
 assert.deepEqual(classifyScraperError(policy),coverage);assert.equal(policy.abortRetries,true)
 assert.equal(policy.nativeCollectionEvidence,audit);assert.equal(policy.cause,original)
 assert.equal(policy.sourceScopeComplete,false);assert.equal(policy.lifecycleCleanupAllowed,false)
 assert.equal(Object.hasOwn(original,'softFailure'),false)
})

test('explicit source coverage gaps already marked soft also stop repeated acquisition',()=>{
 const error=Object.assign(new Error('Incomplete published inventory'),{...coverage})
 assert.equal(applyRetryPolicyToScraperError(error).abortRetries,true)
})

test('structured HTTP outages remain observable beneath a general coverage label',()=>{
 for(const [status,failureKind]of [[403,'blocked_or_access_denied'],[429,'blocked_or_access_denied'],[503,'network_or_timeout'],[202,'upstream_response_pending']]){
  const error=Object.assign(new Error('Incomplete inventory'),{failureKind:'coverage_gap',httpStatus:status})
  assert.deepEqual(classifyScraperError(error),{softFailure:true,upstreamOutage:true,failureKind})
 }
})

test('unknown classifications and genuine local/programming failures stay hard',()=>{
 assert.deepEqual(classifyScraperError(Object.assign(new Error('Unknown inventory'),{failureKind:'unexpected_kind'})),
  {softFailure:false,upstreamOutage:false,failureKind:'hard_failure'})
 for(const error of [new TypeError('Cannot read properties of undefined'),Object.assign(new Error('Actual native contract problem'),{failureKind:'parser_or_contract_error'})])
  assert.deepEqual(classifyScraperError(error),{softFailure:false,upstreamOutage:false,failureKind:'parser_or_contract_error'})
 const missing=Object.assign(new Error('Missing coverage fixture'),{code:'ENOENT',failureKind:'coverage_gap'})
 assert.deepEqual(classifyScraperError(missing),{softFailure:false,upstreamOutage:false,failureKind:'configuration_error'})
 const timeout=Object.assign(new Error('Runner deadline exceeded'),{localTimeout:true,failureKind:'runner_timeout'})
 assert.deepEqual(classifyScraperError(timeout),{softFailure:false,upstreamOutage:false,failureKind:'runner_timeout'})
})
