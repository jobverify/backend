import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {EventEmitter} from 'node:events'
import {PassThrough} from 'node:stream'
import {createScioNativeFetch} from './currentHTTP20261117.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-http-20261206.json.gz',import.meta.url))))
const packet=fixture.packets.find(p=>p.method==='POST'),url=packet.url
const lengthFailure=()=>{const e=fixture.fetchFailures.find(p=>p.url===url).error;return Object.assign(new TypeError(e.message),{cause:Object.assign(new Error(e.cause.message),{code:e.cause.code})})}
const headerFailure=()=>Object.assign(new Error('Parse Error: Invalid header value char'),{code:'HPE_INVALID_HEADER_TOKEN'})
function response(request,callback,p,{truncated=false}={}){
 queueMicrotask(()=>{
  const incoming=new PassThrough();incoming.statusCode=p.status;incoming.headers=p.headers;callback(incoming)
  if(truncated){incoming.write(p.body.slice(0,40));incoming.destroy(Object.assign(new Error('aborted'),{code:'ECONNRESET'}))}
  else incoming.end(p.body)
 })
}

test('SCIO current framing observations retain complete Content-Length bodies and reviewed native programs',()=>{
 assert.equal(fixture.packets.length,3)
 for(const p of fixture.packets){assert.equal(p.complete,true);assert.equal(p.ended,true);assert.equal(p.bodyBytes,Number(p.headers['content-length']));assert.equal(Buffer.byteLength(p.body),p.bodyBytes);assert.equal(createHash('sha256').update(p.body).digest('hex'),p.bodySHA256)}
 assert.equal(fixture.packets[0].bodySHA256,'00e1d67ed814bc31a4f947806792381274546106da463be0e4b4e3fefce855b4')
 assert.ok(fixture.nativeStrictFailures.every(p=>p.error.code==='HPE_INVALID_HEADER_TOKEN'))
 assert.ok(fixture.fetchFailures.every(p=>p.error.cause.code==='UND_ERR_RES_CONTENT_LENGTH_MISMATCH'))
})

for(const p of fixture.packets)test('SCIO confirms native header framing before recovering '+new URL(p.url).pathname,async()=>{
 const attempts=[]
 const fetch=createScioNativeFetch({strictFetch:async()=>{throw lengthFailure()},requestImpl:(target,options,callback)=>{
  assert.equal(target,p.url);assert.equal(options.rejectUnauthorized,true);assert.equal(options.headers['Accept-Encoding'],'identity')
  attempts.push(options.insecureHTTPParser)
  const request=new EventEmitter();request.end=body=>{assert.equal(body,p.requestBody??undefined);if(!options.insecureHTTPParser)queueMicrotask(()=>request.emit('error',headerFailure()));else response(request,callback,p)}
  return request
 }})
 const result=await fetch(p.url,{method:p.method,body:p.requestBody??undefined,headers:{}})
 assert.deepEqual(attempts,[false,true]);assert.equal(result.status,200);assert.equal(result.url,p.url);assert.equal(await result.text(),p.body)
})

for(const code of ['CERT_HAS_EXPIRED','ECONNRESET'])test('SCIO content-length recovery preserves native '+code+' without relaxing its parser',async()=>{
 const attempts=[],problem=Object.assign(new Error(code),{code})
 const fetch=createScioNativeFetch({strictFetch:async()=>{throw lengthFailure()},requestImpl:(_url,options)=>{
  attempts.push(options.insecureHTTPParser);const request=new EventEmitter();request.end=()=>queueMicrotask(()=>request.emit('error',problem));return request
 }})
 await assert.rejects(fetch(url,{method:'POST',body:'{}',headers:{}}),e=>e===problem)
 assert.deepEqual(attempts,[false])
})

test('SCIO never turns a genuinely truncated native body into a header recovery',async()=>{
 const attempts=[]
 const fetch=createScioNativeFetch({strictFetch:async()=>{throw lengthFailure()},requestImpl:(_url,options,callback)=>{
  attempts.push(options.insecureHTTPParser);const request=new EventEmitter();request.end=()=>response(request,callback,packet,{truncated:true});return request
 }})
 const result=await fetch(url,{method:'POST',body:'{}',headers:{}})
 await assert.rejects(result.text(),/aborted/);assert.deepEqual(attempts,[false])
})

test('SCIO native HTTP denial after a fetch framing error is returned without header relaxation',async()=>{
 const attempts=[]
 const fetch=createScioNativeFetch({strictFetch:async()=>{throw lengthFailure()},requestImpl:(_url,options,callback)=>{
  attempts.push(options.insecureHTTPParser);const request=new EventEmitter();request.end=()=>response(request,callback,{...packet,status:403,body:'denied'});return request
 }})
 const result=await fetch(url,{method:'POST',body:'{}',headers:{}})
 assert.equal(result.status,403);assert.equal(await result.text(),'denied');assert.deepEqual(attempts,[false])
})

test('SCIO content-length recovery remains exact-host and preserves caller cancellation before any native retry',async()=>{
 let calls=0;const problem=lengthFailure()
 const fetch=createScioNativeFetch({strictFetch:async()=>{throw problem},requestImpl:()=>{calls++;assert.fail('foreign fallback')}})
 await assert.rejects(fetch('https://foreign.invalid/',{headers:{}}),e=>e===problem);assert.equal(calls,0)
 const controller=new AbortController(),reason=Object.freeze({owner:'SCIO caller'})
 const cancelled=createScioNativeFetch({strictFetch:async()=>{throw problem},requestImpl:(_url,options)=>{
  calls++;const request=new EventEmitter();request.end=()=>queueMicrotask(()=>{controller.abort(reason);request.emit('error',headerFailure())});return request
 }})
 await assert.rejects(cancelled(url,{headers:{},signal:controller.signal}),e=>e===reason);assert.equal(calls,1)
})
