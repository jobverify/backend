import test,{mock} from 'node:test'
import assert from 'node:assert/strict'
import {createCurrentReader} from './currentRead20261219.js'
const HOME='https://www.koinx.com/careers',opaque=Object.freeze({cancelled:'actual-cleanup-owner'})
for(const shape of ['unresolved','cancel-only'])for(const mode of ['deadline','timely-error',null,0,opaque])test(shape+' intermediary retains original body cleanup '+String(mode),async()=>{
 let clock=0,bodyCancels=0,intermediaryCancels=0,thenCalls=0,reads=0,caught
 const caller=new AbortController(),secondary=Error('Timely reader then getter failure'),timer=mock.method(performance,'now',()=>clock)
 const candidate={get then(){if(mode==='deadline')clock=60;else if(mode==='timely-error')throw secondary;else caller.abort(mode);return()=>{thenCalls++;reads++}}}
 if(shape==='cancel-only')candidate.cancel=()=>{intermediaryCancels++;return Promise.resolve()}
 const io=createCurrentReader({signal:caller.signal,sourceTimeoutMs:50,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:()=>({status:200,url:HOME,headers:new Headers({'content-type':'text/html'}),body:{getReader(){return candidate},cancel(){bodyCancels++;return Promise.resolve()}}})},[[HOME,'html']])
 try{try{await io.read(HOME)}catch(error){caught={error}}assert.ok(caught);if(mode==='deadline')assert.equal(caught.error?.name,'TimeoutError');else if(mode==='timely-error')assert.equal(caught.error,secondary);else assert.equal(caught.error,mode);assert.equal(thenCalls,0);assert.equal(reads,0);assert.equal(bodyCancels,1);assert.equal(intermediaryCancels,0)}finally{try{io.close()}catch(error){assert.equal(error,mode)}timer.mock.restore()}
})
test('fulfilled invalid reader without cancellation method falls back to original body',async()=>{
 let bodyCancels=0,reads=0;const primary=Error('Reader failed without cancellation method')
 const io=createCurrentReader({sourceTimeoutMs:1000,requestTimeoutMs:500,requestIntervalMs:0,fetchImpl:()=>({status:200,url:HOME,headers:new Headers({'content-type':'text/html'}),body:{getReader(){return{read(){reads++;throw primary},releaseLock(){}}},cancel(){bodyCancels++;return Promise.resolve()}}})},[[HOME,'html']])
 try{await assert.rejects(io.read(HOME),error=>error===primary);assert.equal(reads,1);assert.equal(bodyCancels,1)}finally{io.close()}
})
test('fully acquired reader remains the sole cleanup owner after a read failure',async()=>{
 let bodyCancels=0,readerCancels=0,releases=0;const primary=Error('Acquired reader read failed')
 const io=createCurrentReader({sourceTimeoutMs:1000,requestTimeoutMs:500,requestIntervalMs:0,fetchImpl:()=>({status:200,url:HOME,headers:new Headers({'content-type':'text/html'}),body:{getReader(){return{read(){throw primary},cancel(reason){assert.equal(reason,primary);readerCancels++;return Promise.resolve()},releaseLock(){releases++}}},cancel(){bodyCancels++;return Promise.resolve()}}})},[[HOME,'html']])
 try{await assert.rejects(io.read(HOME),error=>error===primary);assert.equal(readerCancels,1);assert.equal(releases,1);assert.equal(bodyCancels,0)}finally{io.close()}
})
for(const reason of [null,0,opaque])test('late plain thenable delivers a distinct inherited-method reader after '+String(reason),async()=>{
 const caller=new AbortController();let deliver,entered,bodyCancels=0,readerCancels=0,reads=0,releases=0
 const acquired=new Promise(resolve=>{entered=resolve}),reader=Object.create({read(){reads++},cancel(){readerCancels++;return Promise.resolve()},releaseLock(){releases++}})
 const io=createCurrentReader({signal:caller.signal,sourceTimeoutMs:1000,requestTimeoutMs:500,requestIntervalMs:0,fetchImpl:()=>({status:200,url:HOME,headers:new Headers({'content-type':'text/html'}),body:{getReader(){return{then(resolve){deliver=resolve;entered()}}},cancel(){bodyCancels++;return Promise.resolve()}}})},[[HOME,'html']])
 try{const pending=io.read(HOME);await acquired;caller.abort(reason);await assert.rejects(pending,error=>error===reason);deliver(reader);await new Promise(resolve=>setImmediate(resolve));assert.equal(bodyCancels,1);assert.equal(readerCancels,1);assert.equal(releases,1);assert.equal(reads,0)}finally{try{io.close()}catch(error){assert.equal(error,reason)}}
})
test('synchronous acquisition failure retains body fallback and exact error',async()=>{
 let bodyCancels=0;const primary=Error('Acquisition failed before a reader exists')
 const io=createCurrentReader({sourceTimeoutMs:1000,requestTimeoutMs:500,requestIntervalMs:0,fetchImpl:()=>({status:200,url:HOME,headers:new Headers({'content-type':'text/html'}),body:{getReader(){throw primary},cancel(){bodyCancels++;return Promise.resolve()}}})},[[HOME,'html']])
 try{await assert.rejects(io.read(HOME),error=>error===primary);assert.equal(bodyCancels,1)}finally{io.close()}
})
