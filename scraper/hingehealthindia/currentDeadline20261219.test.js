import test from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {run} from './script.js'
import {runCurrentHinge} from './currentNative.js'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'

const burn=ms=>{const end=performance.now()+ms;while(performance.now()<end){/* Deliberately stall the physical admission boundary. */}}
const never=()=>new Promise(()=>{}),outcome=p=>p.then(value=>({value}),error=>({error}))
const bounded=async p=>{let timer;try{return await Promise.race([outcome(p),new Promise(resolve=>{timer=setTimeout(()=>resolve({watchdog:true}),500)})])}finally{clearTimeout(timer)}}
const registered=createCatalogScraper(getScraperCatalog().find(p=>p.source==='hingehealthindia'))

// A source clock starting after option evaluation permits a physical request
// after the entire entry budget has already been consumed.
for(const [name,entry]of [['direct',runCurrentHinge],['script',run],['registered',options=>registered.run(options)]]){
 test(name+' entry counts source-deadline option getter time before acquisition',async()=>{
  let requests=0,getters=0
  const got=await bounded(entry({get sourceTimeoutMs(){getters++;burn(45);return 10},requestTimeoutMs:1000,fetchImpl(){requests++;return never()}}))
  assert.equal(got.watchdog,undefined);assert.equal(got.error?.name,'TimeoutError');assert.equal(requests,0);assert.equal(getters,1)
 })
 test(name+' entry counts fetch option getter time before acquisition',async()=>{
  let requests=0
  const got=await bounded(entry({sourceTimeoutMs:10,get fetchImpl(){burn(45);return()=>{requests++;return never()}}}))
  assert.equal(got.error?.name,'TimeoutError');assert.equal(requests,0)
 })
}

for(const [name,entry]of [['direct',runCurrentHinge],['script',run]]){
 test(name+' entry checks an already cancelled caller before other getters',async()=>{
  const controller=new AbortController(),reason=Object.freeze({why:'opaque entry cancellation'});controller.abort(reason);let getters=0
  const got=await outcome(entry({signal:controller.signal,get fetchImpl(){getters++;throw Error('must not read transport option')}}))
  assert.equal(got.error,reason);assert.equal(getters,0)
 })
 test(name+' entry preserves caller identity when a later getter aborts and throws',async()=>{
  const controller=new AbortController(),reason=Object.freeze({why:'opaque getter cancellation'});let requests=0
  const got=await outcome(entry({signal:controller.signal,fetchImpl(){requests++;return never()},get sourceTimeoutMs(){controller.abort(reason);throw Error('secondary getter error')}}))
  assert.equal(got.error,reason);assert.equal(requests,0)
 })
}

for(const status of [200,401,403,429,502])test('physical '+status+' headers after the source-only deadline remain timeout',async()=>{
 let requests=0,entities=0,cancels=0
 const got=await bounded(run({sourceTimeoutMs:10,requestTimeoutMs:1000,fetchImpl:async url=>{
  requests++;burn(45);return{url,status,headers:new Headers(),body:{getReader(){entities++;throw Error('late body is unread')},cancel(){cancels++;return never()}}}
 }}))
 assert.equal(got.error?.name,'TimeoutError');assert.equal(got.error?.status,undefined);assert.equal(requests,1);assert.equal(entities,0);assert.equal(cancels,1)
})

for(const status of [200,403])for(const key of ['status','url','headers'])test('delayed '+key+' metadata for '+status+' cannot bypass source admission',async()=>{
 let requests=0,entities=0,cancels=0
 const got=await bounded(run({sourceTimeoutMs:10,requestTimeoutMs:1000,fetchImpl:async url=>{
  requests++;const response={url,status,headers:new Headers(),body:{getReader(){entities++;throw Error('late body is unread')},cancel(){cancels++;return never()}}}
  Object.defineProperty(response,key,{get(){burn(45);return key==='status'?status:key==='url'?url:new Headers()}});return response
 }}))
 assert.equal(got.error?.name,'TimeoutError');assert.equal(got.error?.status,undefined);assert.equal(requests,1);assert.equal(entities,0);assert.equal(cancels,1)
})

test('custom header access consuming the source budget cannot admit a timely-looking denial',async()=>{
 let cancels=0,entities=0
 const got=await bounded(run({sourceTimeoutMs:10,requestTimeoutMs:1000,fetchImpl:async url=>({url,status:403,
  headers:{get(){burn(45);return null}},body:{getReader(){entities++;throw Error('unread')},cancel(){cancels++;return never()}}})}))
 assert.equal(got.error?.name,'TimeoutError');assert.equal(got.error?.status,undefined);assert.equal(entities,0);assert.equal(cancels,1)
})

for(const status of [401,403,429])test('timely '+status+' admission survives disposal crossing the source deadline',async()=>{
 let cancels=0,entities=0,requests=0
 const got=await bounded(run({sourceTimeoutMs:100,requestTimeoutMs:1000,fetchImpl:async url=>{
  requests++;return{url,status,headers:new Headers(),body:{getReader(){entities++;throw Error('denied body is unread')},cancel(){cancels++;burn(140);return never()}}}
 }}))
 assert.equal(got.error?.status,status);assert.equal(got.error?.failureKind,'blocked_or_access_denied');assert.equal(cancels,1);assert.equal(entities,0);assert.equal(requests,1)
})

test('an opaque caller abort during denial disposal outranks both elapsed clocks',async()=>{
 const controller=new AbortController(),reason=Object.freeze({why:'exact disposal caller'});let cancels=0
 const got=await bounded(run({signal:controller.signal,sourceTimeoutMs:100,requestTimeoutMs:100,fetchImpl:async url=>({url,status:403,headers:new Headers(),body:{cancel(){cancels++;controller.abort(reason);burn(140);return never()}}})}))
 assert.equal(got.error,reason);assert.equal(cancels,1)
})

test('a delayed rejected fetch is a source timeout rather than its transport error',async()=>{
 const got=await bounded(run({sourceTimeoutMs:10,requestTimeoutMs:1000,fetchImpl(){burn(45);throw Error('late transport rejection')}}))
 assert.equal(got.error?.name,'TimeoutError');assert.equal(got.error?.status,undefined)
})

test('an ignored source signal still bounds an otherwise nonsettling fetch',async()=>{
 let requests=0
 const got=await bounded(run({sourceTimeoutMs:15,requestTimeoutMs:1000,fetchImpl(){requests++;return never()}}))
 assert.equal(got.error?.name,'TimeoutError');assert.equal(requests,1)
})

test('an asynchronously late denial is disposed once without entity acquisition',async()=>{
 let cancels=0,entities=0
 const got=await bounded(run({sourceTimeoutMs:10,requestTimeoutMs:1000,fetchImpl:async url=>{await delay(40);return{url,status:403,headers:new Headers(),body:{getReader(){entities++;throw Error('unread')},cancel(){cancels++;return never()}}}}}))
 assert.equal(got.error?.name,'TimeoutError');await delay(55);assert.equal(cancels,1);assert.equal(entities,0)
})
