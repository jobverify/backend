import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import test from 'node:test'
import { FIRST_PARTY_ROOT_URL, run } from './script.js'

const current = JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-http-20261129.json.gz', import.meta.url))))
const bytes = Buffer.from(current.bodyBase64, 'base64')
assert.equal(bytes.length, 392)
assert.equal(createHash('sha256').update(bytes).digest('hex'), current.bodySHA256)
assert.equal(current.status, 403)
const held = error => error.code === 'CAREHEALTHINSURANCE_COVERAGE_GAP'
  && error.sourceListingComplete === false && error.sourceScopeComplete === false
  && error.lifecycleCleanupAllowed === false && error.companyIndiaTotal === null && error.companyGlobalTotal === null
  && error.inventoryEvidence.status === 'coverage-gap' && error.inventoryEvidence.reportedTotal === null
const nativeFailure = status => error => held(error) && error.status === status
  && error.httpStatus === status && error.requestedUrl === FIRST_PARTY_ROOT_URL

test('genuine current392-byte HTTP403 retains native status and refuses an inventory', async () => {
  let calls=0, reads=0, cancels=0
  await assert.rejects(run({ fetchImpl:async url => {
    calls++; assert.equal(url,current.url)
    return {status:current.status,url:current.finalUrl,headers:new Headers(),
      text:async () => {reads++;return bytes.toString()},body:{cancel:async () => {cancels++}}}
  } }),nativeFailure(403))
  assert.equal(calls,1);assert.equal(reads,0);assert.equal(cancels,1)
})

for(const cleanup of ['resolve','throw','reject','never']){
  test(`typed HTTP403 precedes foreign final URL and unread body despite cleanup ${cleanup}`,async () => {
    let calls=0,reads=0,cancels=0
    await assert.rejects(run({fetchImpl:async () => {calls++;return {status:403,url:'https://foreign.invalid/',headers:new Headers(),
      text:async () => {reads++;throw Error('unread refusal')},body:{cancel(){cancels++;if(cleanup==='throw')throw Error('cleanup');if(cleanup==='reject')return Promise.reject(Error('cleanup'));if(cleanup==='never')return new Promise(()=>{});return Promise.resolve()}}}
    }}),error=>nativeFailure(403)(error)&&error.responseUrl==='https://foreign.invalid/')
    assert.equal(calls,1);assert.equal(reads,0);assert.equal(cancels,1)
  })
}

test('current200 challenge headers remain blocked before body consumption',async () => {
  for(const header of ['cf-mitigated','x-amzn-waf-action']){
    let reads=0,cancels=0
    await assert.rejects(run({fetchImpl:async url => ({status:200,url,headers:new Headers({[header]:'challenge'}),
      text:async () => {reads++;throw Error('unread challenge')},body:{cancel:async () => {cancels++}}})}),error=>nativeFailure(200)(error)&&error.accessChallenge===true&&error.failureKind==='blocked_or_access_denied')
    assert.equal(reads,0);assert.equal(cancels,1)
  }
})

test('manual native redirect remains HTTP307 and no target or category is requested',async () => {
  let calls=0,reads=0
  await assert.rejects(run({fetchImpl:async (url,init) => {
    calls++;assert.equal(url,FIRST_PARTY_ROOT_URL);assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
    return{status:307,url,headers:new Headers({location:'https://foreign.invalid/careers'}),text:async()=>{reads++;return''},body:{cancel:async()=>{}}}
  }}),nativeFailure(307))
  assert.equal(calls,1);assert.equal(reads,0)
})

test('local aggregate deadline during refused cleanup cannot erase an observed403',async () => {
  let cancels=0
  await assert.rejects(run({timeoutMs:10,fetchImpl:async url=>({status:403,url,headers:new Headers(),body:{cancel(){cancels++;return new Promise(()=>{})}}})}),nativeFailure(403))
  assert.equal(cancels,1)
})

test('explicit caller abort during refused cleanup preserves its opaque reason',async () => {
  const active=new AbortController(),reason=Object.freeze(Object.create(null));let cancels=0,caught
  try{await run({signal:active.signal,fetchImpl:async url=>({status:403,url,headers:new Headers(),body:{cancel(){cancels++;active.abort(reason);throw Error('later cleanup')}}})})}catch(error){caught=error}
  assert.equal(caught,reason);assert.equal(cancels,1)
})

test('unknown original status or successful URL drift remains a coverage hold',async () => {
  for(const status of [null,'403',0,700]){
    await assert.rejects(run({fetchImpl:async url=>({status,url,headers:new Headers(),text:async()=>{throw Error('unread unknown status')}})}),error=>held(error)&&error.status==null)
  }
  await assert.rejects(run({fetchImpl:async()=>({status:200,url:'https://foreign.invalid/',headers:new Headers(),text:async()=>{throw Error('unread drift')}})}),error=>held(error)&&error.status==null)
})

test('successful-body stall still obeys the source aggregate deadline',async () => {
  await assert.rejects(run({timeoutMs:10,fetchImpl:async url=>({status:200,url,headers:new Headers(),text:()=>new Promise(()=>{})})}),error=>held(error)&&/Aggregate source deadline/.test(error.message)&&error.status==null)
})
