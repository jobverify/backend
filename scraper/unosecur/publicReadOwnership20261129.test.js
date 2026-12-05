import assert from 'node:assert/strict'
import test from 'node:test'
import {CAREERS,hash} from './nativeModels.js'
import {createUnosecurPublicRead} from './publicRead.js'

// Deliberately synthetic public transport controls. No employer capture,
// inventory, country, availability, or application qualification is implied.
const deferred=()=>{let resolve;const promise=new Promise(yes=>{resolve=yes});return{promise,resolve}}
const turn=()=>new Promise(resolve=>setImmediate(resolve))
const opaque=()=>Object.freeze({get message(){throw Error('Opaque caller reason inspected')},toString(){throw Error('Opaque caller reason coerced')}})
const state=()=>({calls:0,opens:0,reads:0,bodyCancels:0,readerCancels:0,releases:0})
const response=(stats,{url=CAREERS,status=200,headers={},body=Buffer.from('Original criteria'),read}={})=>{
 let part=0
 const reader={read(){stats.reads++;return read?read():Promise.resolve(part++?{done:true}:{done:false,value:body})},cancel(){stats.readerCancels++;return Promise.resolve()},releaseLock(){stats.releases++}}
 return{url,status,headers:new Headers({'content-type':'text/html',...headers}),body:{getReader(){stats.opens++;return reader},cancel(){stats.bodyCancels++;return Promise.resolve()}}}
}
const exactRejection=async(promise,reason)=>{let rejected=false;try{await promise}catch(error){rejected=true;assert.equal(error,reason)}assert.equal(rejected,true)}
function deadlines(t){
 const original=globalThis.setTimeout,callbacks=new Map()
 t.mock.method(globalThis,'setTimeout',(callback,ms,...args)=>{
  if(ms===180000||ms===20000)callbacks.set(ms,()=>callback(...args))
  return original(callback,ms,...args)
 })
 return{fire(ms){assert.equal(typeof callbacks.get(ms),'function');callbacks.get(ms)()}}
}

test('successful native body consumption releases its actual reader lock and preserves the complete receipt',async()=>{
 const bytes=Buffer.from('Original employer — full criteria\n')
 const original=Object.defineProperty(new Response(bytes,{headers:{'content-type':'text/html','content-length':String(bytes.length)}}),'url',{value:CAREERS})
 const receipts=[],transport=createUnosecurPublicRead({minIntervalMs:0,fetchImpl:()=>original},receipts)
 try{
  const result=await transport.read(CAREERS)
  assert.deepEqual(result.bytes,bytes)
  assert.equal(result.receipt.rawText,bytes.toString('utf8'))
  assert.equal(result.receipt.bodySHA256,hash(bytes))
  assert.equal(result.receipt.bodyBytes,bytes.length)
  assert.equal(receipts.length,1)
  assert.equal(original.body.locked,false)
 }finally{transport.close()}
})

for(const kind of['null','zero','opaque'])test('pacing cancellation retains exact '+kind+' caller reason without a second GET or receipt',async()=>{
 const caller=new AbortController(),reason=kind==='null'?null:kind==='zero'?0:opaque(),stats=state(),receipts=[]
 const transport=createUnosecurPublicRead({signal:caller.signal,minIntervalMs:5000,fetchImpl:()=>{stats.calls++;return response(stats)}},receipts)
 try{
  await transport.read(CAREERS)
  const second=transport.read(CAREERS)
  caller.abort(reason)
  await exactRejection(second,reason)
  assert.equal(stats.calls,1)
  assert.equal(receipts.length,1)
 }finally{transport.close()}
})

for(const kind of['null','zero','opaque'])test('pre-aborted '+kind+' caller never acquires a public response',async()=>{
 const caller=new AbortController(),reason=kind==='null'?null:kind==='zero'?0:opaque(),stats=state(),receipts=[]
 caller.abort(reason)
 const transport=createUnosecurPublicRead({signal:caller.signal,minIntervalMs:0,fetchImpl:()=>{stats.calls++;return response(stats)}},receipts)
 try{await exactRejection(transport.read(CAREERS),reason);assert.equal(stats.calls,0);assert.equal(receipts.length,0)}finally{transport.close()}
})

for(let boundary=1;boundary<=6;boundary++)test('response handoff caller cancellation at microtask'+boundary+' has one disposal and no late receipt completion',async()=>{
 const caller=new AbortController(),reason=boundary%2===0?null:opaque(),stats=state(),receipts=[]
 const transport=createUnosecurPublicRead({signal:caller.signal,minIntervalMs:0,fetchImpl:()=>{
  stats.calls++
  let remaining=boundary
  const abort=()=>{if(--remaining===0)caller.abort(reason);else queueMicrotask(abort)}
  queueMicrotask(abort)
  return Promise.resolve(response(stats,{read:()=>new Promise(()=>{})}))
 }},receipts)
 try{
  await exactRejection(transport.read(CAREERS),reason);await turn()
  assert.equal(stats.calls,1)
  assert.equal(stats.bodyCancels+stats.readerCancels,1)
  assert.equal(stats.releases,stats.opens)
  for(const receipt of receipts){assert.equal(receipt.bodySHA256,null);assert.equal(Object.hasOwn(receipt,'rawText'),false)}
 }finally{transport.close()}
})

for(const timeout of[20000,180000])test((timeout===20000?'request':'source')+' deadline disposes a genuinely late response once without a receipt',async t=>{
 const clock=deadlines(t),entered=deferred(),delivery=deferred(),stats=state(),receipts=[]
 let combined
 const transport=createUnosecurPublicRead({minIntervalMs:0,fetchImpl:(_url,init)=>{stats.calls++;combined=init.signal;entered.resolve();return delivery.promise}},receipts)
 try{
  const operation=transport.read(CAREERS);await entered.promise;clock.fire(timeout)
  await exactRejection(operation,combined.reason)
  assert.equal(receipts.length,0)
  delivery.resolve(response(stats));await turn()
  assert.equal(receipts.length,0)
  assert.equal(stats.bodyCancels,1)
  assert.equal(stats.opens,0)
 }finally{transport.close()}
})

for(const timeout of[20000,180000])test((timeout===20000?'request':'source')+' deadline releases an in-flight reader and cannot complete its receipt later',async t=>{
 const clock=deadlines(t),entered=deferred(),delivery=deferred(),stats=state(),receipts=[]
 let combined
 const transport=createUnosecurPublicRead({minIntervalMs:0,fetchImpl:(_url,init)=>{
  combined=init.signal
  return response(stats,{read:()=>{entered.resolve();return delivery.promise}})
 }},receipts)
 try{
  const operation=transport.read(CAREERS);await entered.promise;clock.fire(timeout)
  await exactRejection(operation,combined.reason)
  const snapshot=structuredClone(receipts)
  assert.equal(snapshot.length,1);assert.equal(snapshot[0].bodySHA256,null)
  assert.equal(stats.readerCancels,1);assert.equal(stats.releases,1)
  delivery.resolve({done:false,value:Buffer.from('Too late')});await turn()
  assert.deepEqual(receipts,snapshot)
  assert.equal(stats.readerCancels,1);assert.equal(stats.releases,1)
 }finally{transport.close()}
})

test('caller cancellation during the final chunk inspection cannot commit a completed receipt',async()=>{
 const caller=new AbortController(),reason=opaque(),stats=state(),receipts=[]
 const transport=createUnosecurPublicRead({signal:caller.signal,minIntervalMs:0,fetchImpl:()=>response(stats,{read:async()=>({get done(){caller.abort(reason);return true}})})},receipts)
 try{
  await exactRejection(transport.read(CAREERS),reason);await turn()
  assert.equal(receipts.length,1)
  assert.equal(receipts[0].bodySHA256,null)
  assert.equal(Object.hasOwn(receipts[0],'rawText'),false)
  assert.equal(stats.readerCancels,1);assert.equal(stats.releases,1)
 }finally{transport.close()}
})

test('caller cancellation from original status metadata cannot append a late receipt',async()=>{
 const caller=new AbortController(),stats=state(),receipts=[],packet=response(stats)
 Object.defineProperty(packet,'status',{get(){caller.abort(null);return 200}})
 const transport=createUnosecurPublicRead({signal:caller.signal,minIntervalMs:0,fetchImpl:()=>packet},receipts)
 try{
  await exactRejection(transport.read(CAREERS),null);await turn()
  assert.equal(receipts.length,0)
  assert.equal(stats.opens,0)
  assert.equal(stats.bodyCancels,1)
 }finally{transport.close()}
})

test('caller cancellation during challenge disposal preserves its exact null reason',async()=>{
 const caller=new AbortController(),stats=state(),receipts=[],packet=response(stats,{headers:{'cf-mitigated':'challenge'}})
 packet.body.cancel=()=>{stats.bodyCancels++;caller.abort(null);return new Promise(()=>{})}
 const transport=createUnosecurPublicRead({signal:caller.signal,minIntervalMs:0,fetchImpl:()=>packet},receipts)
 try{
  await exactRejection(transport.read(CAREERS),null)
  assert.equal(stats.bodyCancels,1);assert.equal(stats.opens,0)
 }finally{transport.close()}
})

for(const header of['cf-mitigated','x-amzn-waf-action'])test('original200 '+header+' challenge retains typed denial and no body acquisition',async()=>{
 const stats=state(),receipts=[]
 const transport=createUnosecurPublicRead({minIntervalMs:0,fetchImpl:()=>response(stats,{headers:{[header]:' CHALLENGE '}})},receipts)
 try{
  await assert.rejects(transport.read(CAREERS),error=>error.httpStatus===200&&error.accessChallenge===true&&error.failureKind==='blocked_or_access_denied'&&error.abortRetries===true&&error.lifecycleCleanupAllowed===false&&error.sourceScopeComplete===false)
  assert.equal(receipts.length,1);assert.equal(receipts[0].status,200);assert.equal(receipts[0].bodySHA256,null)
  assert.equal(stats.opens,0);assert.equal(stats.bodyCancels,1)
 }finally{transport.close()}
})

for(const [label,change,pattern]of[
 ['foreign URL',{url:'https://foreign.invalid/careers'},/HTTP URL changed/],
 ['MIME',{headers:{'content-type':'application/octet-stream'}},/MIME changed/],
 ['advertised size',{headers:{'content-length':'4000001'}},/advertised native response bound/],
 ['encoding',{headers:{'content-encoding':'unreviewed'}},/unreviewed native response encoding/],
])test('unchanged '+label+' guard rejects before body acquisition',async()=>{
 const stats=state(),transport=createUnosecurPublicRead({minIntervalMs:0,fetchImpl:()=>response(stats,change)},[])
 try{await assert.rejects(transport.read(CAREERS),pattern);assert.equal(stats.opens,0);assert.equal(stats.bodyCancels,1)}finally{transport.close()}
})

test('unchanged streamed4MB bound cancels and releases the acquired reader',async()=>{
 const stats=state(),transport=createUnosecurPublicRead({minIntervalMs:0,fetchImpl:()=>response(stats,{body:Buffer.alloc(4000001)})},[])
 try{await assert.rejects(transport.read(CAREERS),/native response byte bound/);assert.equal(stats.readerCancels,1);assert.equal(stats.releases,1)}finally{transport.close()}
})
