import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {setTimeout as delay} from 'node:timers/promises'
import {currentReader,nativeUnavailable} from './currentRead20261120.js'
import {runCurrentPublications,INDEX} from './currentPublished20261120.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const page=INDEX+'native-boundary/',origin=new URL(INDEX).origin
function response({status=200,headers={},cancel=async()=>{}}={}){
 const stats={reads:0,cancels:0,releases:0};let done=false
 const reader={read:async()=>{stats.reads++;if(done)return{done:true};done=true;return{done:false,value:Buffer.from('<p>Native careers</p>')}},cancel:async()=>{stats.cancels++;await cancel()},releaseLock:()=>{stats.releases++}}
 return{stats,packet:{status,url:page,redirected:false,headers:new Headers({'content-type':'text/html',...headers}),body:{getReader:()=>reader,cancel:reader.cancel}}}
}
function create(context,fetchImpl,options={}){
 const io=currentReader([page],[origin],{fetchImpl,requestIntervalMs:0,...options});context.after(()=>io.close());return io
}
for(const [header,status] of [['cf-mitigated',200],['x-amzn-waf-action',200],['cf-mitigated',202],['x-amzn-waf-action',503]])test('explicit native '+header+' HTTP'+status+' is typed and terminal before body interpretation',async context=>{
 const p=response({status,headers:{[header]:' CHALLENGE '}});let calls=0
 const io=create(context,async()=>{calls++;return p.packet})
 await assert.rejects(io.read(page),error=>error.httpStatus===status&&error.accessChallenge===true&&error.failureKind==='blocked_or_access_denied'&&nativeUnavailable(error))
 assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1);assert.equal(io.denied.has(origin),true)
 assert.equal(io.receipts.length,1);assert.equal(io.receipts[0].status,status);assert.equal(io.receipts[0].bodyComplete,false)
 await assert.rejects(io.read(page));assert.equal(calls,1)
})

test('nonchallenge metadata preserves the existing complete native response receipt',async context=>{
 const p=response({headers:{'cf-mitigated':'not-a-challenge'}}),io=create(context,async()=>p.packet)
 const result=await io.read(page)
 assert.equal(result.text,'<p>Native careers</p>');assert.equal(result.bodyComplete,true)
 assert.equal(p.stats.cancels,0);assert.equal(p.stats.releases,1)
})

test('queued caller cancellation starts no physical public read and preserves an opaque reason',async context=>{
 const controller=new AbortController();let calls=0
 const io=create(context,async()=>{calls++;return response().packet},{signal:controller.signal})
 const pending=io.read(page);controller.abort(null)
 await assert.rejects(pending,error=>error===null);assert.equal(calls,0)
})

test('an abort-ignoring late response is disposed without reading its content',async context=>{
 const controller=new AbortController();let resolveFetch
 const p=response(),io=create(context,()=>new Promise(resolve=>{resolveFetch=resolve}),{signal:controller.signal})
 const pending=io.read(page);await new Promise(resolve=>setImmediate(resolve));controller.abort(null)
 await assert.rejects(pending,error=>error===null);resolveFetch(p.packet);await delay(20)
 assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1)
})

test('an opaque caller reason is never inspected while recording a cancelled read',async context=>{
 const controller=new AbortController(),reason=Object.freeze({get message(){throw Error('caller reason must remain opaque')}})
 let started
 const begun=new Promise(resolve=>{started=resolve}),io=create(context,()=>{started();return new Promise(()=>{})},{signal:controller.signal})
 const pending=io.read(page);await begun;controller.abort(reason)
 await assert.rejects(pending,error=>error===reason)
})

for(const [label,reason,wait] of [['null',null,0],['opaque object',Object.freeze({opaque:'caller cleanup reason'}),0],['delayed null',null,10]])test('caller cancellation during challenge cleanup stays exact: '+label,async context=>{
 const controller=new AbortController()
 const p=response({headers:{'cf-mitigated':'challenge'},cancel:async()=>{if(wait)await delay(wait);controller.abort(reason)}})
 const io=create(context,async()=>p.packet,{signal:controller.signal})
 await assert.rejects(io.read(page),error=>error===reason)
 assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1)
})

test('caller cancellation during origin pacing preserves the exact caller reason',async context=>{
 const controller=new AbortController();let calls=0
 const io=create(context,async()=>{calls++;return response().packet},{signal:controller.signal,requestIntervalMs:1000})
 await io.read(page)
 const pending=io.read(page);await new Promise(resolve=>setImmediate(resolve));controller.abort(null)
 await assert.rejects(pending,error=>error===null);assert.equal(calls,1)
})

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-native-20261120.json.gz',import.meta.url))))
for(const header of ['cf-mitigated','x-amzn-waf-action'])test('optional '+header+' HTTP200 challenge preserves known own publications and stops that origin',async()=>{
 const counts=new Map(),calls=[];let challenged=false
 const jobs=await runCurrentPublications({now:()=>fixture.observedAt,requestIntervalMs:0,fetchImpl:async(url,init)=>{
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  const n=counts.get(url)??0;counts.set(url,n+1)
  const packet=fixture.responses.filter(p=>p.requestedUrl===url)[n];assert.ok(packet,'exact retained public graph request')
  const challenge=url!==INDEX&&!challenged;if(challenge)challenged=true
  calls.push({url,challenge})
  return Object.defineProperties(new Response(challenge?'Upstream access challenge':Buffer.from(packet.bodyBase64,'base64'),{status:challenge?200:packet.status,headers:challenge?{'content-type':'text/html',[header]:'challenge'}:packet.headers}),{url:{value:packet.url},redirected:{value:false}})
 }})
 assert.equal(jobs.length,13);assert.equal(calls.length,3)
 assert.equal(jobs.nativeCollectionEvidence.held.length,0)
 assert.equal(jobs.nativeCollectionEvidence.optionalDetailFailures[0].knownOpeningFactsPreserved,true)
 assert.equal(jobs.nativeCollectionEvidence.optionalDetailFailures[0].status,200)
 assert.equal(jobs.nativeCollectionEvidence.originalResponses.at(-1).bodyComplete,false)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.ok(jobs.every(job=>job.sourceDetailComplete===false&&job.lifecycleCleanupAllowed===false))
})
