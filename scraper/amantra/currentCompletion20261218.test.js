import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
const original=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/discovery-20261218.json.gz',import.meta.url))))
const packets=new Map(original.packets.map(packet=>[packet.requestedUrl,packet]))
const fixtureResponse=async url=>{
 const packet=packets.get(url);assert.ok(packet);const response=new Response(Buffer.from(packet.bodyBase64,'base64'),{status:packet.status,headers:packet.headers})
 Object.defineProperty(response,'url',{value:packet.responseUrl??packet.requestedUrl});return response
}
for(const asynchronous of [false,true])test('completion preserves '+(asynchronous?'asynchronous':'synchronous')+' caller cancellation after native closure',async()=>{
 const controller=new AbortController(),reason=Object.freeze(Error('caller completion cancellation'));let calls=0,audits=0
 await assert.rejects(run({maxJobs:1,signal:controller.signal,fetchImpl:async url=>{calls++;return fixtureResponse(url)},onAudit:()=>{
  audits++;if(!asynchronous){controller.abort(reason);return}
  setTimeout(()=>controller.abort(reason),5);return new Promise(()=>{})
 }}),error=>error===reason)
 assert.equal(calls,20);assert.equal(audits,1)
})
test('known denial remains primary when audit callback throws',async()=>{
 let reads=0,audits=0
 await assert.rejects(run({fetchImpl:async url=>{reads++;const response=new Response(null,{status:403,headers:{'content-type':'text/html'}});Object.defineProperty(response,'url',{value:url});return response},onAudit:()=>{audits++;throw Error('audit sink failure')}}),error=>error.status===403)
 assert.equal(reads,1);assert.equal(audits,1)
})
test('known denial does not wait for a never-settling failure audit',async()=>{
 const began=performance.now()
 await assert.rejects(run({fetchImpl:async url=>{const response=new Response(null,{status:429});Object.defineProperty(response,'url',{value:url});return response},onAudit:()=>new Promise(()=>{})}),error=>error.status===429)
 assert.ok(performance.now()-began<1000)
})
test('zero-read completion enforces a monotonic source deadline after synchronous callback work',async()=>{
 let reads=0
 await assert.rejects(run({maxJobs:0,sourceTimeoutMs:40,fetchImpl:()=>{reads++;throw Error('No acquisition')},onAudit:()=>{const began=performance.now();while(performance.now()-began<60){}}}),error=>error.name==='TimeoutError')
 assert.equal(reads,0)
})
test('zero-read completion bounds a never-settling audit callback',async()=>{
 const began=performance.now()
 await assert.rejects(run({maxJobs:0,sourceTimeoutMs:40,onAudit:()=>new Promise(()=>{})}),error=>error.name==='TimeoutError')
 assert.ok(performance.now()-began<1000)
})
for(const mode of ['caller abort','source deadline'])test('rejecting audit promise is observed before '+mode+' checkpoint throws',async()=>{
 const controller=new AbortController(),reason=Object.freeze(Error('caller checkpoint cancellation')),unhandled=[]
 const onUnhandled=error=>unhandled.push(error)
 process.on('unhandledRejection',onUnhandled)
 try{
  await assert.rejects(run({maxJobs:0,sourceTimeoutMs:40,signal:controller.signal,onAudit:async()=>{
   if(mode==='caller abort')controller.abort(reason)
   else{const began=performance.now();while(performance.now()-began<60){}}
   throw Error('rejected audit must be observed')
  }}),error=>mode==='caller abort'?error===reason:error.name==='TimeoutError')
  await new Promise(resolve=>setTimeout(resolve,30))
  assert.equal(unhandled.length,0)
 }finally{process.removeListener('unhandledRejection',onUnhandled)}
})
for(const reason of [null,0,false,'opaque caller reason',Object.freeze({caller:'opaque'})])test('opaque mid-read caller reason is retained: '+JSON.stringify(reason),async()=>{
 const controller=new AbortController();let calls=0,caught=false
 try{await run({signal:controller.signal,fetchImpl:async()=>{calls++;controller.abort(reason);return null}})}
 catch(error){caught=true;assert.equal(error,reason)}
 assert.equal(caught,true);assert.equal(calls,1)
})
