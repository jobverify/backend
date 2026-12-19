import test from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {readKumaranRss,KUMARAN_RSS_URL} from './currentRss20261206.js'

const never=()=>new Promise(()=>{})
async function outcome(promise,ms=1600){
 let timer
 try{return await Promise.race([promise.then(value=>({value}),error=>({error})),new Promise(resolve=>{timer=setTimeout(()=>resolve({unsettled:true}),ms)})])}
 finally{clearTimeout(timer)}
}
for(const[name,cancel]of[['never-settling',never],['throwing',()=>{throw Error('Disposal failed')}]] ){
 test('Kumaran known403 survives '+name+' response disposal without reading denied entity',async()=>{
  let entityReads=0,cancelCalls=0
  const result=await outcome(readKumaranRss({requestIntervalMs:0,fetchImpl:async()=>({status:403,url:KUMARAN_RSS_URL,headers:new Headers({'content-type':'text/html'}),body:{getReader(){entityReads++;throw Error('Denied entity read')},cancel(){cancelCalls++;return cancel()}}})}))
  assert.equal(result.unsettled,undefined);assert.equal(result.error?.status,403);assert.equal(result.error?.abortRetries,true)
  assert.equal(entityReads,0);assert.equal(cancelCalls,1)
 })
}

test('Kumaran RSS caller cancellation bounds a never-settling fetch and retains exact opaque reason',async()=>{
 const controller=new AbortController(),reason=Object.freeze({caller:'stop RSS fetch'})
 const pending=readKumaranRss({requestIntervalMs:0,signal:controller.signal,fetchImpl:never})
 const timer=setTimeout(()=>controller.abort(reason),20)
 try{const result=await outcome(pending,250);assert.equal(result.unsettled,undefined);assert.equal(result.error,reason)}finally{clearTimeout(timer)}
})

test('Kumaran RSS caller cancellation bounds an unread body and owns cancellation',async()=>{
 const controller=new AbortController(),reason=null;let cancelled=0,released=0
 const pending=readKumaranRss({requestIntervalMs:0,signal:controller.signal,fetchImpl:async()=>({status:200,url:KUMARAN_RSS_URL,headers:new Headers({'content-type':'application/rss+xml'}),body:{getReader:()=>({read:never,cancel(){cancelled++;return never()},releaseLock(){released++}})}})})
 const timer=setTimeout(()=>controller.abort(reason),20)
 try{const result=await outcome(pending,250);assert.equal(result.unsettled,undefined);assert.equal(result.error,reason);await delay(10);assert.equal(cancelled,1);assert.equal(released,1)}finally{clearTimeout(timer)}
})

test('Kumaran disposes a late fetch response after caller cancellation',async()=>{
 const controller=new AbortController(),reason=Error('caller stopped');let cancelled=0,deliver
 const pending=readKumaranRss({requestIntervalMs:0,signal:controller.signal,fetchImpl:()=>new Promise(resolve=>{deliver=resolve})})
 await delay(5);controller.abort(reason)
 const result=await outcome(pending,250)
 deliver({status:200,url:KUMARAN_RSS_URL,headers:new Headers({'content-type':'application/rss+xml'}),body:{cancel(){cancelled++;return Promise.resolve()}}})
 await delay(20);assert.equal(result.unsettled,undefined);assert.equal(result.error,reason);assert.equal(cancelled,1)
})

for(const status of [403,429,200])test('Kumaran classifies returned status'+status+' when a synchronous fetch exhausts the request budget',async context=>{
 const now=performance.now.bind(performance);let offset=0,reads=0,disposals=0
 context.mock.method(performance,'now',()=>now()+offset)
 const result=await outcome(readKumaranRss({requestIntervalMs:0,fetchImpl:async()=>{
  offset+=21000
  return{status,url:KUMARAN_RSS_URL,headers:new Headers({'content-type':status===200?'application/rss+xml':'text/html'}),body:{getReader(){reads++;throw Error('Expired or denied entity read')},async cancel(){disposals++}}}
 }}))
 assert.equal(result.unsettled,undefined);assert.equal(reads,0);assert.equal(disposals,1)
 if(status===200)assert.equal(result.error?.name,'TimeoutError')
 else{assert.equal(result.error?.status,status);assert.equal(result.error?.abortRetries,true)}
})

test('Kumaran caller cancellation retains its exact reason ahead of returned denial and elapsed request budget',async context=>{
 const now=performance.now.bind(performance),controller=new AbortController(),reason=Object.freeze({caller:'cancel returned denial'});let offset=0,reads=0,disposals=0
 context.mock.method(performance,'now',()=>now()+offset)
 const result=await outcome(readKumaranRss({requestIntervalMs:0,signal:controller.signal,fetchImpl:async()=>{
  offset+=21000;controller.abort(reason)
  return{status:403,url:KUMARAN_RSS_URL,headers:new Headers({'content-type':'text/html'}),body:{getReader(){reads++;throw Error('Denied entity read')},async cancel(){disposals++}}}
 }}))
 assert.equal(result.unsettled,undefined);assert.equal(result.error,reason);assert.equal(reads,0);assert.equal(disposals,1)
})
