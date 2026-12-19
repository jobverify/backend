import test,{mock} from 'node:test'
import assert from 'node:assert/strict'
import {run,HOMEPAGE_URL} from './script.js'
const body='<html><title>Unqualified synthetic current corporate context</title></html>'
function ok(){return Object.defineProperty(new Response(body,{headers:{'content-type':'text/html'}}),'url',{value:HOMEPAGE_URL})}
for(const throwing of[false,true])test('late '+(throwing?'throwing':'returning')+' audit observer retains source timeout and complete unqualified original',async()=>{
 let clock=0;const timer=mock.method(performance,'now',()=>clock)
 try{await assert.rejects(run({sourceTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async()=>ok(),onAudit(){clock=1001;if(throwing)throw Error('late observer')}}),e=>{assert.equal(e.name,'TimeoutError');assert.equal(e.nativeCollectionEvidence.originals[0].text,body);return true})}finally{timer.mock.restore()}
})
test('noncooperative audit observer stops at owned source budget',async()=>{await assert.rejects(run({sourceTimeoutMs:30,requestTimeoutMs:20,requestIntervalMs:0,fetchImpl:async()=>ok(),onAudit:()=>new Promise(()=>{})}),e=>e.name==='TimeoutError')})
test('final unqualified-audit attachment checks elapsed budget and preserves original',async()=>{
 let clock=0,triggered=0;const timer=mock.method(performance,'now',()=>clock),define=Object.defineProperty
 Object.defineProperty=function(object,key,descriptor){const result=Reflect.apply(define,Object,[object,key,descriptor]);if(key==='nativeCollectionEvidence'&&descriptor.value?.source==='koinx'){triggered++;clock=1001}return result}
 try{await assert.rejects(run({sourceTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async()=>ok()}),e=>{assert.equal(e.name,'TimeoutError');assert.equal(e.nativeCollectionEvidence.originals[0].text,body);return true});assert.ok(triggered>=1)}finally{Object.defineProperty=define;timer.mock.restore()}
})
test('failed unqualified-prefix owner close rechecks deadline and preserves original',async()=>{
 let clock=0,armed=false;const timer=mock.method(performance,'now',()=>clock),define=Object.defineProperty,abort=AbortController.prototype.abort
 Object.defineProperty=function(object,key,descriptor){const result=Reflect.apply(define,Object,[object,key,descriptor]);if(key==='nativeCollectionEvidence'&&descriptor.value?.source==='koinx')armed=true;return result}
 AbortController.prototype.abort=function(...args){const result=Reflect.apply(abort,this,args);if(armed){armed=false;clock=1001}return result}
 try{await assert.rejects(run({sourceTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async()=>ok()}),e=>{assert.equal(e.name,'TimeoutError');assert.equal(e.nativeCollectionEvidence.originals[0].text,body);return true})}finally{Object.defineProperty=define;AbortController.prototype.abort=abort;timer.mock.restore()}
})
for(const reason of[Object.freeze({opaque:'final-owner'}),null,false,0,'','cancelled'])test('final failed-close caller reason remains exact '+String(reason),async()=>{
 let armed=false;const caller=new AbortController(),define=Object.defineProperty,abort=AbortController.prototype.abort
 Object.defineProperty=function(object,key,descriptor){const result=Reflect.apply(define,Object,[object,key,descriptor]);if(key==='nativeCollectionEvidence'&&descriptor.value?.source==='koinx')armed=true;return result}
 AbortController.prototype.abort=function(...args){const result=Reflect.apply(abort,this,args);if(armed){armed=false;caller.abort(reason)}return result}
 try{let result;try{await run({signal:caller.signal,sourceTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async()=>ok()})}catch(error){result={error}}assert.ok(result&&result.error===reason,'Exact caller reason must win final cleanup')}finally{Object.defineProperty=define;AbortController.prototype.abort=abort}
})
test('timely physical429 remains owned across final audit and owner-close-only expiry',async()=>{
 let clock=0,armed=false;const timer=mock.method(performance,'now',()=>clock),define=Object.defineProperty,abort=AbortController.prototype.abort
 Object.defineProperty=function(object,key,descriptor){const result=Reflect.apply(define,Object,[object,key,descriptor]);if(key==='nativeCollectionEvidence'&&descriptor.value?.source==='koinx')armed=true;return result}
 AbortController.prototype.abort=function(...args){const result=Reflect.apply(abort,this,args);if(armed){armed=false;clock=1001}return result}
 try{await assert.rejects(run({sourceTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async url=>({status:429,url,headers:new Headers({'content-type':'text/html'}),body:{async cancel(){}}})}),e=>{assert.equal(e.httpStatus,429);assert.equal(e.nativeCollectionEvidence.originals.length,0);return true})}finally{Object.defineProperty=define;AbortController.prototype.abort=abort;timer.mock.restore()}
})
