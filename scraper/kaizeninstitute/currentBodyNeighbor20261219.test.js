import assert from 'node:assert/strict'
import test from 'node:test'
import {createCurrentReader} from './currentRead20261219.js'
const HOME='https://kaizen.com/in/'
for(const mode of ['reader-then-getter','chunk-done-getter'])test(`immutable neighbor ${mode} prevents later body work`,async t=>{
 let clock=0,thenCalls=0,reads=0,valueGets=0,disposals=0,releases=0;t.mock.method(performance,'now',()=>clock)
 const reader={read(){reads++;return{get done(){if(mode==='chunk-done-getter')clock=60;return false},get value(){valueGets++;return Uint8Array.of(65)}}},cancel(){disposals++},releaseLock(){releases++}}
 const acquired=mode==='reader-then-getter'?{get then(){clock=60;return resolve=>{thenCalls++;resolve(reader)}}}:reader
 const io=createCurrentReader({sourceTimeoutMs:50,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async()=>({status:200,url:HOME,headers:new Headers({'content-type':'text/html'}),body:{getReader(){return acquired},cancel(){disposals++}}})},[[HOME,'metadata-probe']])
 try{await assert.rejects(io.read(HOME),error=>error.name==='TimeoutError')}finally{io.close()}
 assert.equal(thenCalls,0);assert.equal(valueGets,0);assert.equal(reads,mode==='reader-then-getter'?0:1);assert.equal(disposals,1);assert.equal(releases,mode==='reader-then-getter'?0:1)
})

for(const stage of ['getReader-getter','getReader-call','read-getter','read-call','chunk-then-getter','chunk-value-getter'])for(const reason of [undefined,null,Object.freeze({caller:'body-neighbor'})])test(`body boundary ${stage} preserves ${reason===undefined?'deadline':reason===null?'null caller':'opaque caller'} and prevents next work`,async t=>{
 let clock=0,nextCalls=0,disposals=0,releases=0;const caller=new AbortController();t.mock.method(performance,'now',()=>clock)
 const cross=()=>{if(reason===undefined)clock=60;else caller.abort(reason)},chunk={get done(){return false},get value(){if(stage==='chunk-value-getter')cross();return Uint8Array.of(65)}}
 const reader={get read(){if(stage==='read-getter'){cross();return()=>{nextCalls++}}return()=>{if(stage==='read-call'){cross();return{get then(){nextCalls++;return undefined}}}if(stage==='chunk-then-getter')return{get then(){cross();return()=>{nextCalls++}}};return chunk}},cancel(){disposals++},releaseLock(){releases++}}
 const body={get getReader(){if(stage==='getReader-getter'){cross();return()=>{nextCalls++}}return()=>{if(stage==='getReader-call')cross();return reader}},cancel(){disposals++}}
 const io=createCurrentReader({signal:caller.signal,sourceTimeoutMs:50,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async()=>({status:200,url:HOME,headers:new Headers({'content-type':'text/html'}),body})},[[HOME,'metadata-probe']])
 try{await assert.rejects(io.read(HOME),error=>reason===undefined?error.name==='TimeoutError':error===reason)}finally{try{io.close()}catch(error){assert.equal(error,reason)}}
 assert.equal(nextCalls,0);assert.equal(disposals,1);assert.equal(releases,stage==='getReader-getter'?0:1);assert.equal(io.stats().receipts[0].status,200)
})

for(const reason of [undefined,null,0,Object.freeze({caller:'acquisition'})])test(`fulfilled native reader promise is disposed once after ${reason===undefined?'deadline':'caller'} acquisition boundary`,async t=>{
 let clock=0,reads=0,disposals=0,releases=0;const caller=new AbortController();t.mock.method(performance,'now',()=>clock)
 const reader={read(){reads++;return{done:true}},cancel(){disposals++},releaseLock(){releases++}}
 const io=createCurrentReader({signal:caller.signal,sourceTimeoutMs:50,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async()=>({status:200,url:HOME,headers:new Headers({'content-type':'text/html'}),body:{async getReader(){if(reason===undefined)clock=60;else caller.abort(reason);return reader},cancel(){disposals++}}})},[[HOME,'metadata-probe']])
 try{await assert.rejects(io.read(HOME),error=>reason===undefined?error.name==='TimeoutError':error===reason)}finally{try{io.close()}catch(error){assert.equal(error,reason)}}
 assert.equal(reads,0);assert.equal(disposals,1);assert.equal(releases,1)
})

for(const reason of [undefined,null,0,Object.freeze({caller:'body-capability'})])test(`response body getter checks ${reason===undefined?'deadline':'exact caller'} before the next text capability getter`,async t=>{
 let clock=0,textGets=0;const caller=new AbortController();t.mock.method(performance,'now',()=>clock)
 const io=createCurrentReader({signal:caller.signal,sourceTimeoutMs:50,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async()=>({status:200,url:HOME,headers:new Headers({'content-type':'text/html'}),get body(){if(reason===undefined)clock=60;else caller.abort(reason);return undefined},get text(){textGets++;return async()=>''}})},[[HOME,'metadata-probe']])
 try{await assert.rejects(io.read(HOME),error=>reason===undefined?error.name==='TimeoutError':error===reason)}finally{try{io.close()}catch(error){assert.equal(error,reason)}}
 assert.equal(textGets,0);assert.equal(io.stats().receipts[0].status,200)
})
