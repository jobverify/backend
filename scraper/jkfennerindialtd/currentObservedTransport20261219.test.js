import test from 'node:test'
import assert from 'node:assert/strict'
import {createCurrentReader,beginCurrentDeadline} from './currentRead20261219.js'
const url='https://jkfenner.com/',spin=ms=>{const at=performance.now();while(performance.now()-at<ms){/* Synchronous publisher adapter boundary. */}}
for(const status of[401,403,429])for(const disposal of['finite','never'])test(`timely ${status} survives ${disposal} disposal without any body read`,async()=>{
 let reads=0,cancels=0;const io=createCurrentReader({requestTimeoutMs:1000,sourceTimeoutMs:2000,fetchImpl:async()=>({status,url,headers:new Headers({'content-type':'text/html'}),body:{getReader(){reads++;throw Error('denied body read')},cancel(){cancels++;return disposal==='never'?new Promise(()=>{}):undefined}}})},[[url,'html']])
 try{await assert.rejects(io.read(url),e=>e.status===status);assert.equal(reads,0);assert.equal(cancels,1)}finally{io.close()}
})
for(const status of[401,403,429])test(`late ${status} headers are source timeout before denial admission`,async()=>{
 let canceled=0;const io=createCurrentReader({sourceTimeoutMs:10,requestTimeoutMs:100,fetchImpl:async()=>{spin(25);return{status,url,headers:new Headers(),body:{cancel(){canceled++}}}}},[[url,'html']])
 try{await assert.rejects(io.read(url),e=>e.name==='TimeoutError');assert.equal(canceled,1)}finally{io.close()}
})
for(const status of[401,403,429])test(`metadata delay for ${status} cannot outrun original request deadline`,async()=>{
 const io=createCurrentReader({sourceTimeoutMs:100,requestTimeoutMs:10,fetchImpl:async()=>({get status(){spin(25);return status},url,headers:new Headers(),body:{cancel(){}}})},[[url,'html']])
 try{await assert.rejects(io.read(url),e=>e.name==='TimeoutError')}finally{io.close()}
})
test('source entry includes an option getter before request admission',async()=>{
 let calls=0;const entry=beginCurrentDeadline(),options={get sourceTimeoutMs(){spin(25);return 10},fetchImpl:async()=>{calls++}}
 assert.throws(()=>createCurrentReader(options,[[url,'html']],{entry}),e=>e.name==='TimeoutError');assert.equal(calls,0)
})
for(const kind of['fetch','body'])test(`never-settling ${kind} is bounded even when adapter ignores signal`,async()=>{
 const io=createCurrentReader({sourceTimeoutMs:100,requestTimeoutMs:10,fetchImpl:async()=>kind==='fetch'?new Promise(()=>{}):Object.defineProperty(new Response(new ReadableStream({pull(){return new Promise(()=>{})},cancel(){}}),{headers:{'content-type':'text/html'}}),'url',{value:url})},[[url,'html']])
 try{await assert.rejects(io.read(url),e=>e.name==='TimeoutError')}finally{io.close()}
})
const opaque=Object.freeze(Object.defineProperty({marker:'caller'},'code',{get(){throw Error('Caller reason inspected')}}))
for(const reason of[null,0,opaque])test('caller exact reason wins during denial disposal: '+String(reason===opaque?'opaque':reason),async()=>{
 const caller=new AbortController(),io=createCurrentReader({signal:caller.signal,fetchImpl:async()=>({status:403,url,headers:new Headers(),body:{cancel(){caller.abort(reason);return new Promise(()=>{})}}})},[[url,'html']])
 try{await assert.rejects(io.read(url),e=>e===reason)}finally{assert.throws(()=>io.close(),e=>e===reason)}
})
test('challenge metadata is held before any body acquisition',async()=>{
 let reads=0;const io=createCurrentReader({fetchImpl:async()=>({status:200,url,headers:new Headers({'content-type':'text/html','cf-mitigated':'challenge'}),body:{getReader(){reads++;throw Error('challenge body read')},cancel(){}}})},[[url,'html']])
 try{await assert.rejects(io.read(url),/challenge|access|blocked/i);assert.equal(reads,0)}finally{io.close()}
})
test('invalid original stream chunk stops without fabricating a body',async()=>{
 const io=createCurrentReader({fetchImpl:async()=>({status:200,url,headers:new Headers({'content-type':'text/html'}),body:{getReader(){return{async read(){return{done:false,value:'invalid'}},cancel(){},releaseLock(){}}}}})},[[url,'html']])
 try{await assert.rejects(io.read(url),/Uint8Array/)}finally{io.close()}
})
