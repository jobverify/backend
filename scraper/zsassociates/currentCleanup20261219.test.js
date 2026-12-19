// Retains independent cleanup-race controls without changing reviewer artifacts.
import test from 'node:test'
import assert from 'node:assert/strict'
import {currentZSReader} from './currentRead20261219.js'
const url='https://jobs.zs.com/api/jobs?country=India&internal=false&separator=%7C&facetField=country%7Ctags4%7Ctags&limit=10&page=1'
const atURL=response=>Object.defineProperty(response,'url',{value:url})
test('ZS request-only deadline beats a late rejected transport while source is healthy',async t=>{
 let clock=0;t.mock.method(performance,'now',()=>clock)
 const network=Object.freeze(Error('late request rejection')),reader=currentZSReader({sourceTimeoutMs:1000,requestTimeoutMs:10,requestIntervalMs:0,fetchImpl:async()=>{clock=11;throw network}})
 try{await assert.rejects(reader.read(url),error=>error.name==='TimeoutError'&&error!==network)}finally{reader.close()}
})
test('ZS in-budget denial survives request-only cleanup expiry without acquiring a reader',async t=>{
 let clock=0,cancels=0,reads=0;t.mock.method(performance,'now',()=>clock)
 const body={getReader(){reads++;throw Error('Denied body reader forbidden')},cancel(){cancels++;clock=11;return Promise.resolve()}}
 const reader=currentZSReader({sourceTimeoutMs:1000,requestTimeoutMs:10,requestIntervalMs:0,fetchImpl:async()=>{clock=5;return{status:429,url,headers:new Headers({'content-type':'text/html'}),body,bodyUsed:false}}})
 try{await assert.rejects(reader.read(url),error=>error.httpStatus===429&&error.failureKind==='blocked_or_access_denied');assert.equal(reads,0);assert.equal(cancels,1)}finally{reader.close()}
})
test('ZS successful body completing after request-only deadline remains timeout',async t=>{
 let clock=0,cancels=0;t.mock.method(performance,'now',()=>clock)
 const bytes=new TextEncoder().encode('{"jobs":[]}'),reader=currentZSReader({sourceTimeoutMs:1000,requestTimeoutMs:10,requestIntervalMs:0,fetchImpl:async()=>({status:200,url,headers:new Headers({'content-type':'application/json'}),body:{getReader(){return{read(){clock=11;return Promise.resolve({done:false,value:bytes})},cancel(){cancels++},releaseLock(){}}},cancel(){cancels++}}})})
 try{await assert.rejects(reader.read(url),error=>error.name==='TimeoutError');assert.equal(cancels,1)}finally{reader.close()}
})
for(const status of [401,403,429])test('ZS never-settling denial disposal keeps in-budget HTTP '+status,async()=>{
 let cancels=0,reads=0
 const body=new ReadableStream({pull(){reads++},cancel(){cancels++;return new Promise(()=>{})}},{highWaterMark:0})
 const reader=currentZSReader({sourceTimeoutMs:5000,requestTimeoutMs:500,requestIntervalMs:0,fetchImpl:async()=>atURL(new Response(body,{status}))})
 try{await assert.rejects(reader.read(url),error=>error.httpStatus===status&&error.failureKind==='blocked_or_access_denied');assert.equal(cancels,1);assert.equal(reads,0)}finally{reader.close()}
})

