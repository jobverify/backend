import test from 'node:test'
import assert from 'node:assert/strict'
import {originals,responseFor} from './currentTestSupport20261219.js'
globalThis.fetch=async()=>{throw Error('Kreeti rejection regression network forbidden')}
const {run}=await import('./script.js')
const opts={sourceTimeoutMs:1500,requestTimeoutMs:120,requestIntervalMs:0,now:()=> '2026-12-19T00:00:00Z'}
for(const kind of ['first-fetch throw','global-fetch getter throw','thenable getter rejection','original base64 conversion throws','UTF8 decoder throws'])for(const spent of [90,120,150])test(kind+' at '+spent+'ms keeps exact timely error or elapsed request deadline',async t=>{
 let clock=0,triggers=0;const original=Object.freeze({operation:kind,spent}),descriptor=Object.getOwnPropertyDescriptor(globalThis,'fetch'),prepared=responseFor(originals[0]),options={...opts}
 t.mock.method(performance,'now',()=>clock)
 const fail=()=>{triggers++;clock=spent;throw original}
 if(kind==='first-fetch throw')options.fetchImpl=fail
 else if(kind==='global-fetch getter throw')Object.defineProperty(globalThis,'fetch',{configurable:true,get:fail})
 else if(kind==='thenable getter rejection')options.fetchImpl=()=>({get then(){return fail()}})
 else{
  options.fetchImpl=async()=>prepared
  if(kind==='UTF8 decoder throws')t.mock.method(TextDecoder.prototype,'decode',fail)
  else{const from=Buffer.from;t.mock.method(Buffer,'from',function(value,...args){if(value===originals[0].bodyBase64&&args[0]==='base64')return fail();return Reflect.apply(from,Buffer,[value,...args])})}
 }
 try{const error=await run(options).then(()=>assert.fail('unexpected success'),e=>e);assert.equal(triggers,1);if(spent<120)assert.equal(error,original);else assert.equal(error?.name,'TimeoutError')}
 finally{Object.defineProperty(globalThis,'fetch',descriptor)}
})
for(const kind of ['first-fetch throw','UTF8 decoder throws'])for(const reason of [null,0,false,Object.freeze({caller:'opaque'})])test('caller outranks expired '+kind+': '+String(reason),async t=>{
 let clock=0,triggers=0;const caller=new AbortController(),original=Object.freeze({late:'operation'}),prepared=responseFor(originals[0]);t.mock.method(performance,'now',()=>clock)
 const fail=()=>{triggers++;clock=150;caller.abort(reason);throw original},options={...opts,signal:caller.signal,fetchImpl:kind==='first-fetch throw'?fail:async()=>prepared}
 if(kind==='UTF8 decoder throws')t.mock.method(TextDecoder.prototype,'decode',fail)
 await assert.rejects(run(options),e=>e===reason);assert.equal(triggers,1)
})
for(const status of [401,403,429])test('timely observed HTTP '+status+' owns cleanup-only request expiry',async t=>{
 let clock=0,reads=0,cancels=0,bodyReads=0;const headers=new Headers({'content-type':'text/html'});t.mock.method(performance,'now',()=>clock)
 const error=await run({...opts,fetchImpl:async()=>{reads++;clock=5;return {status,url:originals[0].url,headers,body:{getReader(){bodyReads++;assert.fail('denied entity consumed')},cancel(){cancels++;clock=150;return Promise.resolve()}}}}}).then(()=>assert.fail('denial succeeded'),e=>e)
 assert.equal(error.httpStatus,status);assert.equal(error.failureKind,'blocked_or_access_denied');assert.equal(reads,1);assert.equal(cancels,1);assert.equal(bodyReads,0)
})
