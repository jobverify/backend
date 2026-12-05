import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test from 'node:test'
import {run,CAREERS_PAGE_URL,OFFICIAL_CAREERS_HANDOFF_URL} from './script.js'

// Only this configured publisher body is a genuine current HTTP entity.
// Every failed handoff/HTTP response below is an explicitly authored control.
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-publisher-20261129.json.gz',import.meta.url))))
const bytes=Buffer.from(fixture.bodyBase64,'base64'),html=bytes.toString()
assert.equal(createHash('sha256').update(bytes).digest('hex'),fixture.bodySHA256)
assert.equal(fixture.nativeHandoffResponse,null)
const page=(url,body=html)=>({status:200,url,html:body})
const held=e=>e?.failureKind==='source_inventory_unavailable'&&e.sourceScopeComplete===false&&e.lifecycleCleanupAllowed===false&&e.companyIndiaTotal===null&&e.companyGlobalTotal===null
const withFetch=async(fetchImpl,fn)=>{const saved=globalThis.fetch;globalThis.fetch=fetchImpl;try{return await fn()}finally{globalThis.fetch=saved}}
const nativeResponse=(url,{status=200,headers={},text=async()=>html,cancel=async()=>{}}={})=>({status,url,headers:new Headers(headers),text,body:{cancel}})

for(const[description,code,message]of [['TLS','CERT_HAS_EXPIRED','certificate has expired'],['timeout','UND_ERR_CONNECT_TIMEOUT','Connect Timeout Error']]){
 test('genuine publisher plus authored '+description+' handoff failure stays unknown instead of returning an empty inventory',async()=>{
  const cause=Object.assign(new TypeError('fetch failed'),{cause:{code,message}}),calls=[]
  await assert.rejects(run({fetchPage:async url=>{calls.push(url);if(url===CAREERS_PAGE_URL)return page(url);throw cause}}),e=>{
   assert.equal(held(e),true);assert.equal(e.cause,cause)
   const audit=e.nativeCollectionEvidence;assert.equal(audit.currentFirstPartyPublisherVerified,true)
   assert.equal(audit.nativeHandoffHttpStatus,null)
   assert.equal(audit.observedVacancyCount,null);assert.equal(audit.sourceNativeRaw[0].html,html)
   assert.equal(audit.applicationRequests,0);assert.equal(audit.publisherProgramsExecuted,false);return true
  })
  assert.deepEqual(calls,[CAREERS_PAGE_URL,OFFICIAL_CAREERS_HANDOFF_URL])
 })
}

test('authored native403 survives an unread refusing body and refusing cleanup',async()=>{
 let calls=0,reads=0,cancels=0
 await withFetch(async(url,init)=>{calls++;assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.method,'GET');assert.ok(init.signal)
  return nativeResponse(url,{status:403,text:async()=>{reads++;throw Error('must stay unread')},cancel:async()=>{cancels++;throw Error('cleanup refusal')}})
 },async()=>assert.rejects(run(),e=>e.status===403&&e.httpStatus===403&&e.requestedUrl===CAREERS_PAGE_URL&&e.responseUrl===CAREERS_PAGE_URL&&e.abortRetries===true&&e.lifecycleCleanupAllowed===false))
 assert.equal(calls,1);assert.equal(reads,0);assert.equal(cancels,1)
})

test('authored429 and Retry-After survive the source deadline during unending cleanup',async()=>{
 let calls=0,reads=0,cancels=0
 await withFetch(async url=>{calls++;return nativeResponse(url,{status:429,headers:{'retry-after':'7'},text:async()=>{reads++;throw Error('must stay unread')},cancel:()=>{cancels++;return new Promise(()=>{})}})},
  async()=>assert.rejects(run({timeoutMs:50}),e=>e.status===429&&e.retryDelayMs===7000&&e.abortRetries===true&&e.lifecycleCleanupAllowed===false))
 assert.equal(calls,1);assert.equal(reads,0);assert.equal(cancels,1)
})

test('authored200 access challenge never lends publisher identity or consumes its HTML',async()=>{
 let calls=0,reads=0,cancels=0
 await withFetch(async url=>{calls++;return nativeResponse(url,{headers:{'cf-mitigated':'challenge'},text:async()=>{reads++;return html},cancel:async()=>{cancels++}})},
  async()=>assert.rejects(run(),e=>e.status===200&&e.accessChallenge===true&&e.failureKind==='blocked_or_access_denied'&&e.abortRetries===true))
 assert.equal(calls,1);assert.equal(reads,0);assert.equal(cancels,1)
})

test('callback native503 is preserved before publisher markup validation',async()=>{
 const calls=[]
 await assert.rejects(run({fetchPage:async url=>{calls.push(url);return{status:503,url,html:'',headers:{'retry-after':'9'}}}}),e=>e.status===503&&e.retryDelayMs===9000&&e.requestedUrl===CAREERS_PAGE_URL&&e.abortRetries===true)
 assert.deepEqual(calls,[CAREERS_PAGE_URL])
})

test('an authored foreign final port is refused before its successful body is consumed',async()=>{
 let reads=0,cancels=0,calls=0
 await withFetch(async()=>{calls++;return nativeResponse('https://greaveselectricmobility.com:444/careers',{text:async()=>{reads++;return html},cancel:async()=>{cancels++}})},
  async()=>assert.rejects(run(),/verified Greaves Electric Mobility careers page changed materially/))
 assert.equal(calls,1);assert.equal(reads,0);assert.equal(cancels,1)
})

test('a pre-aborted opaque zero reason prevents every reader call',async()=>{
 const caller=new AbortController();caller.abort(0);let calls=0,caught='none'
 try{await run({signal:caller.signal,fetchPage:async url=>{calls++;return page(url)}})}catch(e){caught=e}
 assert.equal(caught,0);assert.equal(calls,0)
})

test('opaque caller cancellation after a successful callback wins without reading the handoff',async()=>{
 const caller=new AbortController(),reason=Object.freeze(Object.create(null));let calls=0,caught
 try{await run({signal:caller.signal,fetchPage:async url=>{calls++;caller.abort(reason);return page(url)}})}catch(e){caught=e}
 assert.equal(caught,reason);assert.equal(calls,1)
})

test('opaque caller null during cleanup wins over the authored nativeHTTP failure',async()=>{
 const caller=new AbortController();let reads=0,cancels=0,caught='none'
 await withFetch(async url=>nativeResponse(url,{status:451,text:async()=>{reads++;return html},cancel:async()=>{cancels++;caller.abort(null);throw Error('cleanup')}}),async()=>{
  try{await run({signal:caller.signal})}catch(e){caught=e}
 })
 assert.equal(caught,null);assert.equal(reads,0);assert.equal(cancels,1)
})

test('an authored opaque200 handoff is an audited inventory hold with unknown country and totals',async()=>{
 const calls=[],opaque='<html><head><title>Careers</title></head><body></body></html>'
 await assert.rejects(run({fetchPage:async url=>{calls.push(url);return page(url,url===CAREERS_PAGE_URL?html:opaque)}}),e=>{
  assert.equal(held(e),true);assert.equal(e.nativeCollectionEvidence.observedVacancyCount,null)
  assert.equal(e.nativeCollectionEvidence.sourceNativeRaw.length,2);assert.equal(e.nativeCollectionEvidence.sourceNativeRaw[1].html,opaque)
  assert.equal(e.nativeCollectionEvidence.country,null);assert.equal(e.nativeCollectionEvidence.legalHiringEmployer,null);assert.equal(e.nativeCollectionEvidence.fullRoleCriteria,null);return true
 })
 assert.deepEqual(calls,[CAREERS_PAGE_URL,OFFICIAL_CAREERS_HANDOFF_URL])
})

test('a changed first-party publisher still requires review without a handoff read',async()=>{
 const calls=[]
 await assert.rejects(run({fetchPage:async url=>{calls.push(url);return page(url,'<html><title>Foreign publisher</title></html>')}}),/verified Greaves Electric Mobility careers page changed materially/)
 assert.deepEqual(calls,[CAREERS_PAGE_URL])
})
