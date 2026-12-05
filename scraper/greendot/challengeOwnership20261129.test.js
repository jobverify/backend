import assert from 'node:assert/strict'
import test from 'node:test'
import {createGreendotNativeBoundary} from './nativeBoundary.js'

const url='https://greendotcorp.wd1.myworkdayjobs.com/en-us/gdc'
const clock=()=>new Date().toISOString()
const turn=()=>new Promise(resolve=>setImmediate(resolve))

for(const mode of['notification failure','metadata failure','caller abort after acquisition'])test('Green Dot metadata ownership regression: '+mode,async()=>{
 const controller=new AbortController(),notificationFailure=Error('controlled peer notification failure'),metadataFailure=Error('controlled native metadata failure')
 let bodyCancels=0,readerOpens=0,releases=0
 const read=createGreendotNativeBoundary({now:clock,requestScheduler:{acquire:async()=>()=>{releases++}},fetchImpl:async()=>{
  if(mode==='caller abort after acquisition')queueMicrotask(()=>controller.abort(null))
  return{url,headers:new Headers({'content-type':'text/html'}),get status(){if(mode==='metadata failure')throw metadataFailure;return 429},body:{getReader(){readerOpens++;throw Error('unread response must not open')},async cancel(){bodyCancels++}}}
 }})
 await assert.rejects(read(url,{signal:controller.signal,onStop(){throw notificationFailure}}),error=>mode==='caller abort after acquisition'?error===null:mode==='notification failure'?error.status===429&&error.cause===notificationFailure:error.cause===metadataFailure)
 assert.equal(readerOpens,0);assert.equal(bodyCancels,1);assert.equal(releases,1)
})

for(const mode of['complete challenge entity','reader failure'])test('Green Dot challenge '+mode+' disposes only the admitted reader',async()=>{
 const events=[],bodyFailure=Error('controlled native reader failure')
 let readCount=0,readerCancels=0,bodyCancels=0
 const read=createGreendotNativeBoundary({now:clock,requestScheduler:{acquire:async()=>()=>events.push('released')},fetchImpl:async()=>({url,status:200,headers:new Headers({'cf-mitigated':'challenge'}),body:{
  getReader(){events.push('opened');return{async read(){if(mode==='reader failure')throw bodyFailure;return readCount++?{done:true}:{done:false,value:new TextEncoder().encode('original entity')}},async cancel(){readerCancels++;events.push('reader-cancelled')}}},
  async cancel(){bodyCancels++;events.push('body-cancelled')},
 }})})
 await assert.rejects(read(url,{html:true,onStop:()=>events.push('stopped')}),error=>error.accessChallenge===true&&(mode==='reader failure'?error.cause===bodyFailure:error.nativeCapture.rawText==='original entity'))
 assert.equal(readerCancels,1);assert.equal(bodyCancels,0)
 assert.deepEqual(events,['stopped','opened','reader-cancelled','released'])
})

test('Green Dot challenge reader-acquisition failure disposes the still unread body and keeps the typed HTTP cause',async()=>{
 const acquisitionFailure=Error('controlled getReader failure');let cancels=0,releases=0
 const read=createGreendotNativeBoundary({now:clock,requestScheduler:{acquire:async()=>()=>{releases++}},fetchImpl:async()=>({url,status:200,headers:new Headers({'cf-mitigated':'challenge'}),body:{getReader(){throw acquisitionFailure},async cancel(){cancels++}}})})
 await assert.rejects(read(url),error=>error.accessChallenge===true&&error.cause===acquisitionFailure)
 assert.equal(cancels,1);assert.equal(releases,1)
})

for(const ownership of['unread body','owned reader'])test('Green Dot challenge keeps scheduler admission until '+ownership+' cleanup settles',async()=>{
 const events=[];let releaseCleanup,settled=false
 const cleanup=new Promise(resolve=>{releaseCleanup=resolve}),notificationFailure=Error('controlled notification failure')
 const body=ownership==='unread body'?{cancel(){events.push('cleanup-started');return cleanup}}:{getReader(){return{async read(){return{done:true}},cancel(){events.push('cleanup-started');return cleanup}}},cancel(){throw Error('A reader-owned body must not be cancelled twice')}}
 const read=createGreendotNativeBoundary({now:clock,requestScheduler:{acquire:async()=>()=>events.push('released')},fetchImpl:async()=>({url,status:200,headers:new Headers({'x-amzn-waf-action':'challenge'}),body})})
 const pending=read(url,{html:true,onStop:()=>{events.push('stopped');if(ownership==='unread body')throw notificationFailure}})
 const checked=assert.rejects(pending,error=>error.accessChallenge===true&&(ownership==='owned reader'||error.cause===notificationFailure)).finally(()=>{settled=true})
 try{await turn();assert.deepEqual(events,['stopped','cleanup-started']);assert.equal(settled,false)}finally{releaseCleanup();await checked}
 assert.deepEqual(events,['stopped','cleanup-started','released']);assert.equal(settled,true)
})

for(const reason of[null,0])test('Green Dot challenge unread cleanup rejection preserves opaque caller reason '+String(reason),async()=>{
 const controller=new AbortController();let cancels=0,releases=0
 const read=createGreendotNativeBoundary({now:clock,requestScheduler:{acquire:async()=>()=>{releases++}},fetchImpl:async()=>{
  queueMicrotask(()=>controller.abort(reason))
  return{url,status:200,headers:new Headers({'cf-mitigated':'challenge'}),body:{getReader(){throw Error('aborted unread body must not open')},async cancel(){cancels++;throw Error('controlled unread cleanup rejection')}}}
 }})
 await assert.rejects(read(url,{signal:controller.signal}),error=>error===reason)
 assert.equal(cancels,1);assert.equal(releases,1)
})
