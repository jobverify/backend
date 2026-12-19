import assert from 'node:assert/strict'
import test from 'node:test'
import {run,createKodoScraper} from './currentNative.js'
import {run as publicRun} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
const provider=getScraperCatalog().find(row=>row.source==='kodo')
const caught=async operation=>{try{await operation()}catch(error){return error}assert.fail('Expected rejection')}
globalThis.fetch=async()=>{throw Error('No network in boundary checks')}
const starts=[['native',run],['public',publicRun],['registered',options=>createCatalogScraper(provider).run(options)]]
for(const[name,start]of starts)for(const key of ['fetchText','fetchImpl','maxRequests','onAudit'])for(const reason of [null,Object.freeze({opaque:'option-caller'})])test(name+' stops all later option getters after '+key+' caller abort '+String(reason),async()=>{
 const controller=new AbortController();let later=0,reads=0,triggered=false
 const options={signal:controller.signal}
 for(const option of ['sourceTimeoutMs','openingTimeoutMs','fetchPage','fetchJson','fetchText','fetchImpl','maxRequests','onAudit','maxJobs','now'])Object.defineProperty(options,option,{enumerable:true,get(){
  if(triggered){later++;throw Error('Later option getter must not execute')}
  if(option===key){triggered=true;controller.abort(reason)}
  return option==='fetchImpl'?async()=>{reads++}:undefined
 }})
 assert.equal(await caught(()=>start(options)),reason);assert.equal(triggered,true);assert.equal(later,0);assert.equal(reads,0)
})
test('factory defaults signal abort prevents passed getter access',async()=>{
 const controller=new AbortController(),reason=Object.freeze({opaque:'defaults'});let later=0
 const defaults={get signal(){controller.abort(reason);return controller.signal}}
 const options={get fetchImpl(){later++;throw Error('Must not execute')}}
 assert.equal(await caught(()=>createKodoScraper(defaults).run(options)),reason);assert.equal(later,0)
})
for(const[name,start]of starts)test(name+' whole source deadline starts before option getters',async t=>{
 let elapsed=0,later=0,reads=0;t.mock.method(performance,'now',()=>elapsed)
 const options={get sourceTimeoutMs(){elapsed=91;return 100},get openingTimeoutMs(){elapsed=101;return 50},get fetchText(){later++;return undefined},fetchImpl:async()=>{reads++}}
 const error=await caught(()=>start(options));assert.match(error?.message??'',/deadline|reservation/);assert.equal(later,0);assert.equal(reads,0)
})
for(const stage of ['status','url','redirected','headers','content-type','getReader','done'])test('monotonic request deadline stops the boundary after '+stage,async t=>{
 let elapsed=0,later=0,reads=0,shifted=false,cancelled=0;t.mock.method(performance,'now',()=>elapsed)
 const boundary=(name,value)=>{if(shifted){later++;throw Error('Later response boundary must not execute')}if(name===stage){elapsed=60;shifted=true}return value}
 const reader={read:async()=>({get done(){return boundary('done',false)},get value(){return boundary('value',new Uint8Array([1]))}}),cancel(){cancelled++},releaseLock(){}}
 const body={getReader(){return boundary('getReader',reader)},cancel(){cancelled++}}
 const response={get status(){return boundary('status',200)},get url(){return boundary('url','https://www.kodo.com/')},get redirected(){return boundary('redirected',false)},get headers(){return boundary('headers',{get(){return boundary('content-type','text/html')}})},body}
 const error=await caught(()=>run({requestTimeoutMs:50,fetchImpl:async()=>{reads++;return response}}))
 assert.match(error?.message??'',/request deadline/);assert.equal(later,0);assert.equal(reads,1);assert.ok(cancelled>=1)
})
for(const status of [401,403,429,451])test('timely physical denial '+status+' precedes later metadata and cleanup time',async t=>{
 let elapsed=0,later=0,cancelled=0;t.mock.method(performance,'now',()=>elapsed)
 const response={status,get url(){later++;throw Error('Denied URL metadata is not needed')},body:{cancel(){elapsed=100;cancelled++}}}
 const error=await caught(()=>run({requestTimeoutMs:50,fetchImpl:async()=>response}))
 assert.equal(error.status,status);assert.equal(error.failureKind,'blocked_or_access_denied');assert.equal(later,0);assert.equal(cancelled,1)
})
test('caller cancellation during denial cleanup wins with its exact null reason',async()=>{
 const controller=new AbortController();let later=0
 const response={status:403,get url(){later++;throw Error('Not needed')},body:{cancel(){controller.abort(null)}}}
 assert.equal(await caught(()=>run({signal:controller.signal,fetchImpl:async()=>response})),null);assert.equal(later,0)
})

for(const[name,start]of [...starts,['factory-defaults',options=>createKodoScraper(options).run()]])for(const target of ['sourceTimeoutMs','fetchImpl'])for(const reason of [null,Object.freeze({opaque:'descriptor-caller'})])test(name+' descriptor failure after '+target+' preserves caller '+String(reason),async()=>{
 const controller=new AbortController(),secondary=Error('Secondary property descriptor failure');let reads=0,later=0,triggered=false
 const values={signal:controller.signal,get fetchImpl(){if(triggered)later++;return async()=>{reads++}}}
 const options=new Proxy(values,{getOwnPropertyDescriptor(object,key){if(key===target){triggered=true;controller.abort(reason);throw secondary}return Reflect.getOwnPropertyDescriptor(object,key)}})
 assert.equal(await caught(()=>start(options)),reason);assert.equal(triggered,true);assert.equal(reads,0);assert.equal(later,0)
})

for(const target of ['sourceTimeoutMs','fetchImpl'])test('second passed descriptor trap for '+target+' cannot replace caller reason',async()=>{
 const controller=new AbortController(),reason=Object.freeze({opaque:'second-descriptor'});let traps=0,reads=0
 const values={signal:controller.signal,sourceTimeoutMs:undefined,fetchImpl:async()=>{reads++}}
 const options=new Proxy(values,{getOwnPropertyDescriptor(object,key){if(key===target&&++traps===2){controller.abort(reason);throw Error('Secondary owner descriptor failure')}return Reflect.getOwnPropertyDescriptor(object,key)}})
 assert.equal(await caught(()=>run(options)),reason);assert.equal(traps,2);assert.equal(reads,0)
})
