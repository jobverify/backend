import test from 'node:test'
import assert from 'node:assert/strict'
import {captureCurrentOptions,createCurrentReader} from './currentRead20261219.js'
const url='https://www.kathirsudhirautomation.com/',settle=promise=>promise.then(value=>({value}),error=>({error}))
for(const stage of ['operation-return','then-getter'])for(const elapsed of [90,120,150])test('bounded observer '+stage+' at '+elapsed,async t=>{
 let now=0,gets=0,calls=0;t.mock.method(performance,'now',()=>now)
 const value={get then(){gets++;if(stage==='then-getter')now=elapsed;return resolve=>{calls++;resolve()}}}
 const io=createCurrentReader(captureCurrentOptions({},{sourceTimeoutMs:120,requestIntervalMs:0}),new Set([url]));io.beginClosing()
 const result=await settle(io.wait(()=>{if(stage==='operation-return')now=elapsed;return value}));io.close()
 if(elapsed<120){assert.equal(result.error,undefined);assert.equal(gets,1);assert.equal(calls,1)}
 else{assert.equal(result.error?.name,'TimeoutError');assert.equal(gets,stage==='operation-return'?0:1);assert.equal(calls,0)}
})
for(const stage of ['operation-return','then-getter'])for(const reason of [null,0,Object.freeze({kind:'observer-caller'})])test('bounded observer '+stage+' preserves caller '+String(reason),async()=>{
 let gets=0,calls=0;const caller=new AbortController(),value={get then(){gets++;if(stage==='then-getter')caller.abort(reason);return resolve=>{calls++;resolve()}}}
 const io=createCurrentReader(captureCurrentOptions({},{signal:caller.signal}),new Set([url]))
 const result=await settle(io.wait(()=>{if(stage==='operation-return')caller.abort(reason);return value}));try{io.close()}catch(error){assert(error===reason,'Close reason changed')}
 assert(result.error===reason,'Exact caller reason changed');assert.equal(gets,stage==='operation-return'?0:1);assert.equal(calls,0)
})
test('a valid thenable settles once even when its producer throws after resolution',async()=>{
 const io=createCurrentReader(captureCurrentOptions({},{}),new Set([url]));let calls=0
 try{const result=await settle(io.wait(()=>({then(resolve,reject){calls++;resolve(42);reject(Error('ignored second settlement'));throw Error('ignored after resolution')}})));assert.equal(result.error,undefined);assert.equal(calls,1)}finally{io.close()}
})
test('native promise own then property is not inspected by the reader',async()=>{
 const io=createCurrentReader(captureCurrentOptions({},{}),new Set([url]));let gets=0
 const value=Promise.resolve(42);Object.defineProperty(value,'then',{get(){gets++;throw Error('replaceable then must not run')}})
 try{const result=await settle(io.wait(()=>value));assert.equal(result.error,undefined);assert.equal(gets,0)}finally{io.close()}
})
test('thenable cycles reject without looping or extending the budget',async()=>{
 const io=createCurrentReader(captureCurrentOptions({},{}),new Set([url]));const value={then(resolve){resolve(value)}}
 try{const result=await settle(io.wait(()=>value));assert.equal(result.error?.name,'TypeError')}finally{io.close()}
})
