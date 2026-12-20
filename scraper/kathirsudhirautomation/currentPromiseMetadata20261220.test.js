import test from 'node:test'
import assert from 'node:assert/strict'
import {captureCurrentOptions,createCurrentReader} from './currentRead20261219.js'
const url="https://www.kathirsudhirautomation.com/",settle=p=>p.then(value=>({value}),error=>({error}))
const make=options=>{const io=createCurrentReader(captureCurrentOptions({},options),new Set([url]));io.beginClosing();return io}
for(const elapsed of [120,150])test('native Promise metadata stays unread after operation expiry '+elapsed,async t=>{
 let now=0,gets=0;t.mock.method(performance,'now',()=>now)
 const value=Promise.resolve(42);Object.defineProperty(value,'constructor',{get(){gets++;return Promise}})
 const io=make({sourceTimeoutMs:120}),result=await settle(io.wait(()=>{now=elapsed;return value}));io.close()
 assert.equal(result.error?.name,'TimeoutError');assert.equal(gets,0)
})
for(const reason of [null,0,Object.freeze({kind:'native-metadata-caller'})])test('native Promise metadata stays unread after exact caller '+String(reason),async()=>{
 let gets=0;const caller=new AbortController(),value=Promise.resolve(42);Object.defineProperty(value,'constructor',{get(){gets++;return Promise}})
 const io=make({signal:caller.signal}),result=await settle(io.wait(()=>{caller.abort(reason);return value}));try{io.close()}catch(error){assert(error===reason)}
 assert(result.error===reason);assert.equal(gets,0)
})
for(const nested of [false,true])for(const shape of ['intrinsic-getter','species-getter','throwing-getter'])test('native Promise nonstandard metadata is rejected without effects '+shape+' nested '+nested,async()=>{
 let constructorGets=0,speciesGets=0,speciesConstructions=0;const unhandled=[],listener=error=>unhandled.push(error)
 const Species=class extends Promise{constructor(executor){speciesConstructions++;super(executor)}}
 const value=Promise.resolve(42);Object.defineProperty(value,'constructor',{get(){constructorGets++;if(shape==='throwing-getter')throw Error('Untrusted constructor getter');return shape==='intrinsic-getter'?Promise:{get[Symbol.species](){speciesGets++;return Species}}}})
 process.on('unhandledRejection',listener)
 const io=make({sourceTimeoutMs:80})
 try{
  const result=await settle(io.wait(()=>nested?{then(resolve){resolve(value)}}:value));await new Promise(resolve=>setImmediate(resolve))
  assert.equal(result.error?.name,'TypeError');assert.match(result.error.message,/native Promise constructor metadata/)
  assert.equal(constructorGets,0);assert.equal(speciesGets,0);assert.equal(speciesConstructions,0);assert.equal(unhandled.length,0)
 }finally{io.close();process.off('unhandledRejection',listener)}
})
for(const ownConstructor of [false,true])test('ordinary native Promise ignores replaceable then with own intrinsic constructor '+ownConstructor,async()=>{
 let gets=0;const value=Promise.resolve(42);Object.defineProperty(value,'then',{get(){gets++;throw Error('Own then must remain unread')}})
 if(ownConstructor)Object.defineProperty(value,'constructor',{value:Promise})
 const io=make({});try{const result=await settle(io.wait(()=>({then(resolve){resolve(value)}})));assert.equal(result.error,undefined);assert.equal(result.value.value,42);assert.equal(gets,0)}finally{io.close()}
})
test('native Promise subclass is rejected without running its species',async()=>{
 let speciesGets=0;class PublisherPromise extends Promise{static get[Symbol.species](){speciesGets++;return Promise}}
 const value=PublisherPromise.resolve(42),io=make({});try{const result=await settle(io.wait(()=>value));assert.equal(result.error?.name,'TypeError');assert.equal(speciesGets,0)}finally{io.close()}
})
test('ordinary native rejection preserves its exact error',async()=>{
 const reason=Object.freeze({kind:'native-rejection'}),value=Promise.reject(reason),io=make({})
 try{const result=await settle(io.wait(()=>value));assert(result.error===reason)}finally{io.close()}
})
test('ordinary native late reader releases both original and resolved owners once',async()=>{
 let resolveReader,bodyCancels=0,readerCancels=0,releases=0
 const promise=new Promise(resolve=>{resolveReader=resolve});Object.defineProperty(promise,'then',{get(){return assert.fail('Late native promise own then must remain unread')}})
 const response={status:200,url,redirected:false,headers:new Headers({'content-type':'text/html'}),body:{getReader(){return promise},cancel(){bodyCancels++}}}
 const io=make({sourceTimeoutMs:1500,requestTimeoutMs:20,requestIntervalMs:0,fetchImpl:()=>response})
 try{const result=await settle(io.read(url,'html'));assert.equal(result.error?.name,'TimeoutError');resolveReader({read(){assert.fail('No late read')},cancel(){readerCancels++},releaseLock(){releases++}});await new Promise(resolve=>setImmediate(resolve));assert.equal(bodyCancels,1);assert.equal(readerCancels,1);assert.equal(releases,1)}finally{io.close()}
})
