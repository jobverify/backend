// Regression controls retained from the independent deadline-order review.
import test from 'node:test'
import assert from 'node:assert/strict'
import {currentZSReader} from './currentRead20261219.js'
const url='https://jobs.zs.com/api/jobs?country=India&internal=false&separator=%7C&facetField=country%7Ctags4%7Ctags&limit=10&page=1'
function denied(status,onCancel=()=>{}){
 const body=new ReadableStream({cancel:onCancel})
 return Object.defineProperty(new Response(body,{status,headers:{'content-type':'text/html'}}),'url',{value:url})
}
for(const status of [401,403,429])test('ZS late '+status+' headers cannot qualify a denial after the original source deadline',async t=>{
 let clock=0,cancels=0;t.mock.method(performance,'now',()=>clock)
 const reader=currentZSReader({sourceTimeoutMs:100,requestIntervalMs:0,fetchImpl:async()=>{clock=101;return denied(status,()=>{cancels++})}})
 try{await assert.rejects(reader.read(url),error=>error.name==='TimeoutError');assert.equal(cancels,1)}finally{reader.close()}
})
test('ZS late denial headers cannot override the absolute per-request deadline',async t=>{
 let clock=0;t.mock.method(performance,'now',()=>clock)
 const reader=currentZSReader({sourceTimeoutMs:1000,requestTimeoutMs:10,requestIntervalMs:0,fetchImpl:async()=>{clock=11;return denied(403)}})
 try{await assert.rejects(reader.read(url),error=>error.name==='TimeoutError')}finally{reader.close()}
})
test('ZS rejected await after the original source deadline remains a timeout',async t=>{
 let clock=0;t.mock.method(performance,'now',()=>clock)
 const network=Object.freeze(Error('Synthetic late transport rejection'))
 const reader=currentZSReader({sourceTimeoutMs:100,requestIntervalMs:0,fetchImpl:async()=>{clock=101;throw network}})
 try{await assert.rejects(reader.read(url),error=>error.name==='TimeoutError')}finally{reader.close()}
})
test('ZS already received in-budget denial survives source-only expiry during cleanup',async t=>{
 let clock=0;t.mock.method(performance,'now',()=>clock)
 const reader=currentZSReader({sourceTimeoutMs:100,requestIntervalMs:0,fetchImpl:async()=>{clock=50;return denied(403,()=>{clock=101})}})
 try{await assert.rejects(reader.read(url),error=>error.httpStatus===403&&error.failureKind==='blocked_or_access_denied')}finally{reader.close()}
})
test('ZS exact opaque caller reason precedes late-header local deadlines',async t=>{
 let clock=0;t.mock.method(performance,'now',()=>clock)
 const caller=new AbortController(),reason=Object.freeze({caller:'independent-deadline-order'})
 const reader=currentZSReader({signal:caller.signal,sourceTimeoutMs:100,requestIntervalMs:0,fetchImpl:async()=>{clock=101;caller.abort(reason);return denied(403)}})
 try{await assert.rejects(reader.read(url),error=>error===reason)}finally{reader.close()}
})
