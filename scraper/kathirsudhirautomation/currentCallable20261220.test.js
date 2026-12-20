import test from 'node:test'
import assert from 'node:assert/strict'
import {captureCurrentOptions,createCurrentReader} from './currentRead20261219.js'
const url="https://www.kathirsudhirautomation.com/",settle=p=>p.then(value=>({value}),error=>({error}))
for(const mode of ['headers-iterator','reader-call'])for(const effect of ['deadline','null','zero','opaque','throw'])test(mode+' ignores replaceable callable metadata with '+effect,async t=>{
 let time=0,gets=0,calls=0,reads=0,cancels=0,releases=0;t.mock.method(performance,'now',()=>time)
 const caller=new AbortController(),opaque=Object.freeze({kind:'callable-metadata'}),bytes=Buffer.from('<p>Genuine stream bytes</p>')
 const effectful=()=>{gets++;if(effect==='deadline')time=150;else if(effect==='throw')throw opaque;else caller.abort(effect==='null'?null:effect==='zero'?0:opaque)}
 const reader={read(){assert.equal(this,reader);reads++;return reads===1?{done:false,value:bytes}:{done:true}},cancel(){cancels++},releaseLock(){assert.equal(this,reader);releases++}}
 const getReader=function(){assert.equal(this,body);return reader},body={getReader,cancel(){cancels++}},headers=new Headers({'content-type':'text/html','x-source':'preserved','set-cookie':'private=omitted'})
 if(mode==='headers-iterator')Object.defineProperty(headers,Symbol.iterator,{get(){effectful();return function(){calls++;return{next(){return{done:true}}}}}})
 else Object.defineProperty(getReader,'call',{get(){effectful();return function(){calls++;return reader}}})
 const io=createCurrentReader(captureCurrentOptions({},{signal:caller.signal,sourceTimeoutMs:1000,requestTimeoutMs:120,requestIntervalMs:0,fetchImpl:()=>({status:200,url,redirected:false,headers,body})}),new Set([url]));io.beginClosing()
 const result=await settle(io.read(url,'html'));try{io.close()}catch(error){assert.equal(error,caller.signal.reason)}
 assert.equal(gets,0);assert.equal(calls,0);assert.equal(result.error,undefined);assert.deepEqual(result.value.raw,bytes)
 assert.equal(result.value.receipt.headers['x-source'],'preserved');assert.equal(Object.hasOwn(result.value.receipt.headers,'set-cookie'),false)
 assert.equal(reads,2);assert.equal(cancels,0);assert.equal(releases,1)
})
test('original native Headers ignore an own entries accessor',async()=>{
 let gets=0;const bytes=Buffer.from('<p>Native response</p>'),response=Object.defineProperties(new Response(bytes,{headers:{'content-type':'text/html'}}),{url:{value:url},redirected:{value:false}})
 Object.defineProperty(response.headers,'entries',{get(){gets++;throw Error('Own entries accessor must remain unread')}})
 const io=createCurrentReader(captureCurrentOptions({},{requestIntervalMs:0,fetchImpl:()=>response}),new Set([url]));io.beginClosing()
 try{const result=await io.read(url,'html');assert.deepEqual(result.raw,bytes);assert.equal(gets,0)}finally{io.close()}
})
test('non-native iterable headers are refused without invoking their iterator',async()=>{
 let iteratorCalls=0,bodyCalls=0,cancels=0;const headers={[Symbol.iterator](){iteratorCalls++;return[['content-type','text/html']][Symbol.iterator]()}}
 const response={status:200,url,redirected:false,headers,body:{getReader(){bodyCalls++;return{read(){return{done:true}},releaseLock(){}}},cancel(){cancels++}}}
 const io=createCurrentReader(captureCurrentOptions({},{requestIntervalMs:0,fetchImpl:()=>response}),new Set([url]));io.beginClosing()
 try{const result=await settle(io.read(url,'html'));assert.equal(result.error?.name,'TypeError');assert.equal(iteratorCalls,0);assert.equal(bodyCalls,0);assert.equal(cancels,1)}finally{io.close()}
})
