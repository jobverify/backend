import test from 'node:test'
import assert from 'node:assert/strict'
import {createCurrentReader} from './currentTransport20261120.js'
const url='https://www.skyscanner.com/declared-public-careers'
const original=(body='<p>Original public document</p>',{status=200,headers={}}={})=>Object.defineProperty(new Response(body,{status,headers:{'content-type':'text/html',...headers}}),'url',{value:url})
for(const[status,header]of[[200,'cf-mitigated'],[200,'x-amzn-waf-action'],[202,'x-amzn-waf-action'],[503,'cf-mitigated']])test('Skyscanner HTTP'+status+' explicit '+header+' retains source denial before body parsing and holds the origin',async()=>{
 let requests=0,opens=0,cancels=0
 const io=createCurrentReader('skyscanner',[url],{requestIntervalMs:0,fetchImpl:async()=>{
  requests++;return{status,url,redirected:false,headers:new Headers({'content-type':'application/octet-stream',[header]:' CHALLENGE ','retry-after':'9'}),body:{getReader(){opens++;throw Error('Confirmed challenge entity must remain unread')},cancel(){cancels++}}}
 }})
 try{
  let primary
  await assert.rejects(io.read(url),error=>{primary=error;return error.status===status&&error.httpStatus===status&&error.accessChallenge===true&&error.failureKind==='public_access_denied'&&error.abortRetries===true&&error.lifecycleCleanupAllowed===false})
  assert.equal(opens,0);assert.equal(cancels,1);assert.equal(requests,1);if(status===503)assert.equal(primary.retryDelayMs,9000)
  await assert.rejects(io.read(url),error=>error===primary);assert.equal(requests,1);assert.deepEqual(io.stats().deniedOrigins,['https://www.skyscanner.com'])
 }finally{io.close()}
})
test('Skyscanner ordinary200 with unrelated challenge-like values retains its original body',async()=>{
 const io=createCurrentReader('skyscanner',[url],{requestIntervalMs:0,fetchImpl:async()=>original(undefined,{headers:{'cf-mitigated':'not-challenge','x-amzn-waf-action':'challenge-extra'}})})
 try{const page=await io.read(url);assert.equal(page.body,'<p>Original public document</p>');assert.equal(page.receipt.bodyComplete,true);assert.deepEqual(io.stats().deniedOrigins,[])}finally{io.close()}
})
test('Skyscanner ordinary503 keeps its complete original receipt and existing generic HTTP failure',async()=>{
 const io=createCurrentReader('skyscanner',[url],{requestIntervalMs:0,fetchImpl:async()=>original('Unavailable',{status:503})})
 try{await assert.rejects(io.read(url),error=>error.httpStatus===503&&error.accessChallenge!==true&&error.failureKind===undefined);assert.equal(io.stats().receipts[0].bodyComplete,true);assert.deepEqual(io.stats().deniedOrigins,[])}finally{io.close()}
})
for(const reason of[null,0,Object.freeze({get message(){throw Error('opaque reason inspected')}})])test('Skyscanner pacing preserves exact caller '+(reason===null?'null':reason===0?'zero':'opaque')+' reason',async()=>{
 const caller=new AbortController();let requests=0
 const io=createCurrentReader('skyscanner',[url],{signal:caller.signal,requestIntervalMs:1000,fetchImpl:async()=>{requests++;return original()}})
 try{await io.read(url);const pending=io.read(url);caller.abort(reason);let rejected=false;try{await pending}catch(error){rejected=true;assert.equal(error,reason)}assert.equal(rejected,true);assert.equal(requests,1)}finally{io.close()}
})
test('Skyscanner pacing preserves its source-owned deadline without a timers AbortError wrapper',async()=>{
 let requests=0
 const io=createCurrentReader('skyscanner',[url],{sourceTimeoutMs:200,requestIntervalMs:1000,fetchImpl:async()=>{requests++;return original()}})
 try{await io.read(url);await assert.rejects(io.read(url),error=>error.name==='TimeoutError'&&error.message==='Current native source deadline');assert.equal(requests,1)}finally{io.close()}
})
