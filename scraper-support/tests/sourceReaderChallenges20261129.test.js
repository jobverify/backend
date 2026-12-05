import assert from 'node:assert/strict'
import test from 'node:test'
import {createCurrentReader as cms} from '../../scraper/cmscomputers/currentRead20261120.js'
import {createCurrentReader as karza} from '../../scraper/karzatechnologies/currentRead20261120.js'
import {createCurrentReader as leverage} from '../../scraper/leverageedu/currentRead20261119.js'
import {createCurrentReader as lybrate} from '../../scraper/lybrate/currentRead20261119.js'

const url='https://careers.example.org/public-native'
function packet({status=200,headers={}}={}){
 const stats={reads:0,cancels:0,releases:0};let done=false
 const reader={async read(){stats.reads++;if(done)return{done:true};done=true;return{done:false,value:Buffer.from('<p>Published native response</p>')}},async cancel(){stats.cancels++},releaseLock(){stats.releases++}}
 return{stats,response:{url,status,redirected:false,headers:new Headers({'content-type':'text/html',...headers}),body:{getReader:()=>reader,cancel:reader.cancel}}}
}
for(const [name,create]of [['CMS Computers',cms],['Karza Technologies',karza],['Leverage Edu',leverage],['Lybrate',lybrate]]){
 for(const [header,status]of [['cf-mitigated',200],['x-amzn-waf-action',200],['cf-mitigated',301],['x-amzn-waf-action',404]])test(name+' rejects explicit '+header+' challenge on allowedHTTP'+status+' before reading a body',async context=>{
  const p=packet({status,headers:{[header]:' CHALLENGE '}});let calls=0
  const io=create({requestIntervalMs:0,fetchImpl:async()=>{calls++;return p.response}},value=>value===url)
  context.after(()=>io.close())
  await assert.rejects(io.read(url,{allowedStatuses:[200,301,404]}),error=>error.httpStatus===status&&error.accessChallenge===true&&error.failureKind==='blocked_or_access_denied'&&error.abortRetries===true)
  assert.equal(calls,1);assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1)
  const audit=io.stats().originalResponses
  assert.equal(audit.length,1);assert.equal(audit[0].status,status);assert.equal(audit[0].bodyComplete,false)
 })
 for(const status of [200,404])test(name+' preserves a nonchallenge intentionally allowedHTTP'+status+' response',async context=>{
  const p=packet({status,headers:{'cf-mitigated':'not-a-challenge'}})
  const io=create({requestIntervalMs:0,fetchImpl:async()=>p.response},value=>value===url)
  context.after(()=>io.close())
  const result=await io.read(url,{allowedStatuses:[200,404]})
  assert.equal(result.status,status);assert.equal(result.text,'<p>Published native response</p>')
  assert.equal(io.stats().originalResponses[0].bodyComplete,true)
 })
 test(name+' retains ordinary typedHTTP503 retry hints and disposes the unread entity',async context=>{
  const p=packet({status:503,headers:{'retry-after':'7'}})
  const io=create({requestIntervalMs:0,fetchImpl:async()=>p.response},value=>value===url)
  context.after(()=>io.close())
  await assert.rejects(io.read(url),error=>error.httpStatus===503&&error.retryDelayMs===7000&&error.failureKind==='network_or_timeout')
  assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1)
 })
 test(name+' keeps pre-aborted caller cancellation exact without public I/O',()=>{
  const controller=new AbortController();controller.abort(null);let calls=0
  assert.throws(()=>create({signal:controller.signal,requestIntervalMs:0,fetchImpl:async()=>{calls++;return packet().response}},()=>true),error=>error===null)
  assert.equal(calls,0)
 })
}
