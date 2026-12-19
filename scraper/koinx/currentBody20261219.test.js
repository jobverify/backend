import test,{mock} from 'node:test'
import assert from 'node:assert/strict'
import {createCurrentReader} from './currentRead20261219.js'
const HOME='https://www.koinx.com/careers'
for(const at of['getReader','read'])test('absolute source budget bounds synchronous '+at+' before further stream work',async()=>{
 let clock=0,reads=0,cancels=0;const timer=mock.method(performance,'now',()=>clock),io=createCurrentReader({sourceTimeoutMs:100,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async url=>({status:200,url,headers:new Headers({'content-type':'text/html'}),body:{getReader(){if(at==='getReader')clock=150;return{read(){reads++;if(at==='read')clock=150;return Promise.resolve({done:false,value:new Uint8Array([65])})},cancel(){cancels++;return Promise.resolve()},releaseLock(){}}}}})},[[HOME,'html']])
 try{await assert.rejects(io.read(HOME),e=>e.name==='TimeoutError');assert.equal(reads,at==='getReader'?0:1);assert.equal(cancels,1)}finally{io.close();timer.mock.restore()}
})
for(const [name,source,request]of[['source',100,1000],['request',1000,100]])test('UTF8 decode remains inside absolute '+name+' deadline',async()=>{
 let clock=0;const timer=mock.method(performance,'now',()=>clock),decode=TextDecoder.prototype.decode
 TextDecoder.prototype.decode=function(...args){const result=Reflect.apply(decode,this,args);clock=150;return result}
 const io=createCurrentReader({sourceTimeoutMs:source,requestTimeoutMs:request,requestIntervalMs:0,fetchImpl:async url=>Object.defineProperty(new Response(new Uint8Array([65]),{headers:{'content-type':'text/html'}}),'url',{value:url})},[[HOME,'html']])
 try{await assert.rejects(io.read(HOME),e=>e.name==='TimeoutError')}finally{io.close();TextDecoder.prototype.decode=decode;timer.mock.restore()}
})
