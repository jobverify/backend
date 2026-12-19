import fs from 'node:fs'
import assert from 'node:assert/strict'
import test,{mock} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {run,createKukuFMScraper} from './script.js'
import {dispatchCurrentKuku} from './currentNative20261219.js'
const runCurrentKale=options=>dispatchCurrentKuku(options,()=>{throw Error('Only current native programme cohort expected')})
import {createCurrentReader} from './currentRead20261219.js'

const originalFixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-discovery-20261219.json.gz',import.meta.url)))),fixture={originals:[originalFixture.originals[3]]}
const HOME='https://app.pyjamahr.com/careers?company=Kuku%20FM&company_uuid=8B92017E1E&isHeaderVisible=true&is_careers_page=true'
async function controlled({source=100,request=100,status=403,beforeHeaders=0,metadataClock,cleanupClock,entryGetter,entryPath='run',reason,abortOnCleanup=false}={}){
 let clock=0,calls=0,bodyReads=0,cancels=0
 const timer=mock.method(performance,'now',()=>clock),caller=new AbortController()
 const options={sourceTimeoutMs:source,requestTimeoutMs:request,requestIntervalMs:0,signal:caller.signal,fetchImpl:async url=>{
  calls++;clock=Math.max(clock,beforeHeaders)
  if(status===200&&metadataClock===undefined){const p=fixture.originals[(calls-1)%3];assert.equal(url,p.url);return Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status,headers:p.headers}),'url',{value:p.finalURL})}
  const headers=new Headers({'content-type':'text/html'})
  if(metadataClock!==undefined){const iterate=headers[Symbol.iterator];headers[Symbol.iterator]=function*(){clock=Math.max(clock,metadataClock);yield* Reflect.apply(iterate,this,[])}}
  return{status,url,headers,body:{getReader(){bodyReads++;throw Error('Denied entity must not be read')},cancel(){cancels++;if(cleanupClock!==undefined)clock=Math.max(clock,cleanupClock);if(abortOnCleanup)caller.abort(reason);return Promise.resolve()}}}
 }}
 if(entryGetter){const value=options[entryGetter];Object.defineProperty(options,entryGetter,{get(){clock=Math.max(clock,10001);return value}})}
 let io
 try{
  try{const operation=entryPath==='factory'?createKukuFMScraper().run(options):entryPath==='native'?runCurrentKale(options):entryPath==='reader'?(io=createCurrentReader(options,[[HOME,'html']]),io.read(HOME)):run(options)
   return{value:await operation,calls,bodyReads,cancels}}catch(error){return{error,calls,bodyReads,cancels}}
 }finally{io?.close();timer.mock.restore()}
}
for(const status of[401,403,429])for(const[deadline,source,request,beforeHeaders]of[
 ['late source',100,100,150],['exact source',100,100,100],['late request',1000,10,50],['exact request',1000,10,10],
])test('KukuFM '+deadline+' '+status+' headers retain timeout ownership',async()=>{
 const result=await controlled({status,source,request,beforeHeaders});assert.equal(result.error?.name,'TimeoutError');assert.equal(result.error?.httpStatus,undefined);assert.equal(result.calls,1);assert.equal(result.bodyReads,0);assert.equal(result.cancels,1)
})
for(const status of[401,403,429])test('KukuFM timely '+status+' survives cleanup-only source expiry',async()=>{
 const result=await controlled({status,beforeHeaders:5,cleanupClock:150});assert.equal(result.error?.httpStatus,status);assert.equal(result.error?.failureKind,'blocked_or_access_denied');assert.equal(result.calls,1);assert.equal(result.bodyReads,0);assert.equal(result.cancels,1)
})
for(const status of[401,403,429])test('KukuFM timely '+status+' survives cleanup-only request expiry',async()=>{
 const result=await controlled({status,source:1000,request:10,beforeHeaders:5,cleanupClock:50});assert.equal(result.error?.httpStatus,status);assert.equal(result.calls,1);assert.equal(result.bodyReads,0);assert.equal(result.cancels,1)
})
test('KukuFM metadata iteration must complete before HTTP admission',async()=>{
 const result=await controlled({beforeHeaders:5,metadataClock:150});assert.equal(result.error?.name,'TimeoutError');assert.equal(result.calls,1);assert.equal(result.bodyReads,0);assert.equal(result.cancels,1)
})
test('KukuFM late successful headers keep timeout ownership',async()=>{
 const result=await controlled({status:200,beforeHeaders:150});assert.equal(result.error?.name,'TimeoutError');assert.equal(result.calls,1)
})
for(const entryPath of['run','factory','native','reader'])for(const entryGetter of['signal','sourceTimeoutMs','requestTimeoutMs','requestIntervalMs','fetchImpl',...(entryPath==='run'||entryPath==='factory'?['fetchText']:[])])
 test('KukuFM '+entryPath+' starts before '+entryGetter+' option access',async()=>{
  const result=await controlled({source:10000,request:10000,status:200,entryGetter,entryPath});assert.equal(result.error?.name,'TimeoutError');assert.equal(result.calls,0)
 })
for(const reason of[Object.freeze({owner:'kukufm-cleanup-caller'}),null])test('KukuFM exact opaque caller reason beats timely denial and cleanup deadline',async()=>{
 const result=await controlled({beforeHeaders:5,cleanupClock:150,abortOnCleanup:true,reason});assert.equal(result.error,reason);assert.equal(result.calls,1);assert.equal(result.bodyReads,0);assert.equal(result.cancels,1)
})
test('KukuFM caller cancellation owns a non-cooperative transport',async()=>{
 const caller=new AbortController(),reason=Object.freeze({owner:'kukufm-pending-caller'});let calls=0
 const pending=run({signal:caller.signal,sourceTimeoutMs:10000,requestIntervalMs:0,fetchImpl:()=>{calls++;return new Promise(()=>{})}}),timer=setTimeout(()=>caller.abort(reason),5)
 try{await assert.rejects(pending,error=>error===reason);assert.equal(calls,1)}finally{clearTimeout(timer)}
})

test('KukuFM public dispatch preserves the first caller signal without rereading it',async()=>{
 const caller=new AbortController(),other=new AbortController(),reason=Object.freeze({owner:'innoval-single-signal'});let signals=0,calls=0
 const options={sourceTimeoutMs:1000,requestTimeoutMs:20,requestIntervalMs:0,fetchImpl:()=>{calls++;caller.abort(reason);return new Promise(()=>{})}}
 Object.defineProperty(options,'signal',{get(){signals++;return signals===1?caller.signal:other.signal}})
 await assert.rejects(run(options),error=>error===reason);assert.equal(signals,1);assert.equal(calls,1)
})
