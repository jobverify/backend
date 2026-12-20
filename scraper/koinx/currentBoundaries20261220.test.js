import test,{mock} from 'node:test'
import assert from 'node:assert/strict'
import {createCurrentReader} from './currentRead20261219.js'
import {run} from './script.js'
const HOME='https://www.koinx.com/careers',opaque=Object.freeze({cancelled:'boundary'}),reasons=[null,0,opaque]
function ownClock(){let clock=0;const timer=mock.method(performance,'now',()=>clock);return{advance(){clock=150},restore(){timer.mock.restore()}}}
function response(body){return{status:200,url:HOME,headers:new Headers({'content-type':'text/html'}),body}}
test('direct reader stops after sourceTimeoutMs getter establishes an expired budget',()=>{
 const clock=ownClock();let later=0,caught
 try{try{createCurrentReader({get sourceTimeoutMs(){clock.advance();return 100},get requestTimeoutMs(){later++;throw Error('secondary failure')},fetchImpl(){throw Error('No network')}},[[HOME,'html']])}catch(error){caught=error}assert.equal(caught?.name,'TimeoutError');assert.equal(later,0)}finally{clock.restore()}
})
for(const reason of reasons)test('direct option getter keeps exact caller '+String(reason),()=>{
 const caller=new AbortController();let later=0,caught
 try{createCurrentReader({signal:caller.signal,get sourceTimeoutMs(){caller.abort(reason);return 100},get requestTimeoutMs(){later++;throw Error('secondary failure')}},[[HOME,'html']])}catch(error){caught={error}}
 assert.ok(caught&&caught.error===reason);assert.equal(later,0)
})
for(const stage of ['audit','reader'])for(const mode of ['deadline',...reasons])test(stage+' then getter checks boundary before invoking returned method '+String(mode),async()=>{
 const clock=ownClock(),caller=new AbortController();let calls=0,cancels=0,io,error
 const value={get then(){if(mode==='deadline')clock.advance();else caller.abort(mode);return()=>{calls++}},cancel(){cancels++;return Promise.resolve()}}
 const options={signal:caller.signal,sourceTimeoutMs:100,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async()=>stage==='audit'?Object.defineProperty(new Response('<html>Timing only</html>',{headers:{'content-type':'text/html'}}),'url',{value:HOME}):response({getReader(){return value},cancel(){cancels++;return Promise.resolve()}}),onAudit:()=>value}
 try{try{await(stage==='audit'?run(options):(io=createCurrentReader(options,[[HOME,'html']]),io.read(HOME)))}catch(value){error={value}}assert.ok(error);if(mode==='deadline')assert.equal(error.value?.name,'TimeoutError');else assert.equal(error.value,mode);assert.equal(calls,0);if(stage==='reader')assert.equal(cancels,1)}finally{try{io?.close()}catch(value){assert.equal(value,mode)}clock.restore()}
})
for(const mode of ['deadline',...reasons])test('chunk done getter stops before value getter '+String(mode),async()=>{
 const clock=ownClock(),caller=new AbortController();let values=0,cancels=0,io,error
 const chunk={get done(){if(mode==='deadline')clock.advance();else caller.abort(mode);return false},get value(){values++;return new Uint8Array([65])}}
 try{io=createCurrentReader({signal:caller.signal,sourceTimeoutMs:100,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async()=>response({getReader(){return{read(){return Promise.resolve(chunk)},cancel(){cancels++;return Promise.resolve()},releaseLock(){}}}})},[[HOME,'html']]);try{await io.read(HOME)}catch(value){error={value}}assert.ok(error);if(mode==='deadline')assert.equal(error.value?.name,'TimeoutError');else assert.equal(error.value,mode);assert.equal(values,0);assert.equal(cancels,1)}finally{try{io?.close()}catch(value){assert.equal(value,mode)}clock.restore()}
})
test('observer result then getter is inspected once without async reassimilation',async()=>{
 let getters=0
 await assert.rejects(run({sourceTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async()=>Object.defineProperty(new Response('<html>Timing only</html>',{headers:{'content-type':'text/html'}}),'url',{value:HOME}),onAudit:()=>({get then(){getters++;return undefined}})}),error=>/unqualified current corporate/.test(error.message))
 assert.equal(getters,1)
})
test('synchronous adapter settles reader then expires: actual reader remains owned',async()=>{
 const clock=ownClock();let cancels=0,reads=0,io
 const reader={read(){reads++;return Promise.resolve({done:true})},cancel(){cancels++;return Promise.resolve()},releaseLock(){}}
 try{io=createCurrentReader({sourceTimeoutMs:100,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async()=>response({getReader(){return{then(resolve){resolve(reader);clock.advance()}}}})},[[HOME,'html']]);await assert.rejects(io.read(HOME),e=>e.name==='TimeoutError');assert.equal(reads,0);assert.equal(cancels,1)}finally{io?.close();clock.restore()}
})
for(const mode of ['deadline',...reasons])test('fetch result then getter stops before returned method '+String(mode),async()=>{
 const clock=ownClock(),caller=new AbortController();let methods=0,io,error
 try{io=createCurrentReader({signal:caller.signal,sourceTimeoutMs:100,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:()=>({get then(){if(mode==='deadline')clock.advance();else caller.abort(mode);return()=>{methods++}}})},[[HOME,'html']]);try{await io.read(HOME)}catch(value){error={value}}assert.ok(error);if(mode==='deadline')assert.equal(error.value?.name,'TimeoutError');else assert.equal(error.value,mode);assert.equal(methods,0)}finally{try{io?.close()}catch(value){assert.equal(value,mode)}clock.restore()}
})
test('in-budget reader thenable first resolution wins over a later throw',async()=>{
 let reads=0,releases=0
 const reader={read(){reads++;return{then(resolve){resolve({done:true});throw Error('After resolution is ignored')}}},releaseLock(){releases++}}
 const io=createCurrentReader({sourceTimeoutMs:1000,requestTimeoutMs:500,requestIntervalMs:0,fetchImpl:()=>response({getReader(){return{then(resolve){resolve(reader);throw Error('After resolution is ignored')}}}})},[[HOME,'html']])
 try{assert.equal((await io.read(HOME)).text,'');assert.equal(reads,1);assert.equal(releases,1)}finally{io.close()}
})
for(const at of ['fetch','reader'])for(const reason of reasons)test('late native Promise '+at+' owner is canceled after exact caller '+String(reason),async()=>{
 const caller=new AbortController();let deliver,arrived,bodyCancels=0,readerCancels=0,reads=0,releases=0
 const pending=new Promise(resolve=>{deliver=resolve}),entered=new Promise(resolve=>{arrived=resolve})
 const reader={read(){reads++;return Promise.resolve({done:true})},cancel(){readerCancels++;return Promise.resolve()},releaseLock(){releases++}}
 const body={getReader(){arrived();return pending},cancel(){bodyCancels++;return Promise.resolve()}}
 const io=createCurrentReader({signal:caller.signal,sourceTimeoutMs:1000,requestTimeoutMs:500,requestIntervalMs:0,fetchImpl:()=>{if(at==='fetch'){arrived();return pending}return response(body)}},[[HOME,'html']])
 try{const result=io.read(HOME);await entered;caller.abort(reason);await assert.rejects(result,error=>error===reason);deliver(at==='fetch'?response(body):reader);await new Promise(resolve=>setImmediate(resolve));assert.equal(bodyCancels,1);assert.equal(readerCancels,at==='reader'?1:0);assert.equal(releases,at==='reader'?1:0);assert.equal(reads,0)}finally{try{io.close()}catch(error){assert.equal(error,reason)}}
})
test('native reader Promise acquired after synchronous expiry retains actual cleanup ownership',async()=>{
 const clock=ownClock();let reads=0,cancels=0,bodyCancels=0,releases=0
 const reader={read(){reads++;return Promise.resolve({done:true})},cancel(){cancels++;return Promise.resolve()},releaseLock(){releases++}}
 const io=createCurrentReader({sourceTimeoutMs:100,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:()=>response({getReader(){clock.advance();return Promise.resolve(reader)},cancel(){bodyCancels++;return Promise.resolve()}})},[[HOME,'html']])
 try{await assert.rejects(io.read(HOME),e=>e.name==='TimeoutError');await new Promise(resolve=>setImmediate(resolve));assert.equal(reads,0);assert.equal(cancels,1);assert.equal(releases,1);assert.equal(bodyCancels,1)}finally{io.close();clock.restore()}
})
for(const mode of ['deadline',...reasons])test('final entity metadata getter checks before next property '+String(mode),async()=>{
 const clock=ownClock(),caller=new AbortController();let statuses=0,urls=0,io,error
 const packet={get status(){if(++statuses===2){if(mode==='deadline')clock.advance();else caller.abort(mode)}return 200},get url(){urls++;return HOME},headers:new Headers({'content-type':'text/html'}),body:null}
 try{io=createCurrentReader({signal:caller.signal,sourceTimeoutMs:100,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:()=>packet},[[HOME,'html']]);try{await io.read(HOME)}catch(value){error={value}}assert.ok(error);if(mode==='deadline')assert.equal(error.value?.name,'TimeoutError');else assert.equal(error.value,mode);assert.equal(urls,1)}finally{try{io?.close()}catch(value){assert.equal(value,mode)}clock.restore()}
})
