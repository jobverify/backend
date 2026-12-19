import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createIqviaScraper} from './script.js'
import {classifyScraperError} from '../../scraper-support/utils/failureClassification.js'

const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/terminal-denial-20261219.json.gz',import.meta.url))))
function replay(t,onDeniedHeaders,detailHeadersDelayMs=0){
 const state={reads:[],started:performance.now(),denialHeadersAt:null,cancelled:0,entityReads:0}
 t.mock.method(globalThis,'fetch',async(input,init={})=>{
  const url=String(input),p=capture.packets.find(p=>p.url===url)
  assert.ok(p,'No uncaptured endpoint '+url);assert.equal(init.method||'GET','GET');state.reads.push(url)
  if(detailHeadersDelayMs&&/\/en\/jobs\//.test(url))await new Promise(resolve=>setTimeout(resolve,detailHeadersDelayMs))
  const response=Object.defineProperties(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),{url:{value:p.responseURL},redirected:{value:p.redirected}})
  if(p.status===403){
   if(state.denialHeadersAt===null){state.denialHeadersAt=performance.now()-state.started;onDeniedHeaders?.(state)}
   Object.defineProperty(response,'body',{value:{cancel(){state.cancelled++;return new Promise(()=>{})},getReader(){state.entityReads++;throw Error('Denied entity must not be consumed')}}})
  }
  return response
 })
 return state
}
const stopped=state=>{
 assert.deepEqual(state.reads,capture.packets.map(p=>p.url))
 assert.equal(state.cancelled,3);assert.equal(state.entityReads,0)
}

for(const sourceDeadlineMs of[1000,5000])test('IQVIA preserves observed HTTP403 and native observations through unresponsive disposal with source deadline '+sourceDeadlineMs,async t=>{
 const state=replay(t)
 await assert.rejects(createIqviaScraper().run({sourceDeadlineMs}),error=>{
  assert.ok(state.denialHeadersAt<sourceDeadlineMs,'Genuine denial headers arrived before the source expired')
  assert.equal(error.status,403,error.stack)
  assert.equal(classifyScraperError(error).failureKind,'blocked_or_access_denied')
  const observations=error.recruitmentObservations
  assert.equal(observations.nativeOpeningRows.length,3636)
  assert.equal(observations.observedOpeningDetails.length,1)
  assert.equal(observations.observedOpeningDetails[0].nativeInstanceId,'R1580194-0')
  assert.ok(observations.observedOpeningDetails[0].nativeFullDescription.length>300)
  assert.equal(observations.closingReconciled,false)
  assert.equal(observations.lifecycleCleanupAllowed,false)
  return true
 })
 stopped(state)
})

for(const afterSourceDeadline of[false,true])test('IQVIA retains exact frozen caller reason during denied disposal '+(afterSourceDeadline?'after source expiry':'before source expiry'),async t=>{
 const controller=new AbortController(),reason=Object.freeze({caller:'iqvia-denied-disposal',afterSourceDeadline})
 const sourceDeadlineMs=1000
 let timer
 t.after(()=>clearTimeout(timer))
 const state=replay(t,state=>{
  const delay=afterSourceDeadline?Math.max(1,sourceDeadlineMs+50-(performance.now()-state.started)):10
  timer=setTimeout(()=>controller.abort(reason),delay)
 })
 await assert.rejects(createIqviaScraper().run({signal:controller.signal,sourceDeadlineMs}),error=>error===reason)
 assert.ok(state.denialHeadersAt<sourceDeadlineMs)
 if(afterSourceDeadline)assert.ok(performance.now()-state.started>=sourceDeadlineMs)
 stopped(state)
 assert.deepEqual(reason,{caller:'iqvia-denied-disposal',afterSourceDeadline})
})

test('IQVIA retains the source timeout when no public denial has been observed',async t=>{
 let reads=0
 t.mock.method(globalThis,'fetch',async(_url,init)=>{
  reads++
  return new Promise((_resolve,reject)=>{
   const abort=()=>reject(init.signal.reason)
   init.signal.addEventListener('abort',abort,{once:true});if(init.signal.aborted)abort()
  })
 })
 await assert.rejects(createIqviaScraper().run({sourceDeadlineMs:50}),error=>error.name==='TimeoutError'&&error.failureKind==='coverage_gap'&&error.status===undefined)
 assert.equal(reads,1)
})

test('IQVIA does not replace an expired source budget with denial headers received only afterwards',async t=>{
 const sourceDeadlineMs=1000,state=replay(t,undefined,sourceDeadlineMs+50)
 await assert.rejects(createIqviaScraper().run({sourceDeadlineMs}),error=>error.name==='TimeoutError'&&error.failureKind==='coverage_gap'&&error.status===undefined)
 assert.ok(state.denialHeadersAt>=sourceDeadlineMs)
 stopped(state)
})
