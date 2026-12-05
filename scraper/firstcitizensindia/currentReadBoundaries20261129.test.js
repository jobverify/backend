import assert from 'node:assert/strict'
import test from 'node:test'
import {setTimeout as delay} from 'node:timers/promises'
import {runCurrentFirstCitizensInventory} from './currentNative20261111.js'

const corporate='https://www.firstcitizens.com/'
function packet({status=200,url=corporate,headers={},cancel=async()=>{}}={}){
 const stats={reads:0,cancels:0};let done=false
 const reader={read:async()=>{stats.reads++;if(done)return{done:true};done=true;return{done:false,value:Buffer.from('Public body should remain uninterpreted')}},cancel:async()=>{stats.cancels++;await cancel()},releaseLock(){}}
 return{stats,response:{status,url,headers:new Headers({'content-type':'text/html',...headers}),body:{getReader:()=>reader,cancel:reader.cancel}}}
}
for(const status of [401,403,429,451,503])test('First Citizens preserves HTTP'+status+' metadata and disposes its unread body',async()=>{
 const p=packet({status,headers:{'retry-after':'7'}});let calls=0
 await assert.rejects(runCurrentFirstCitizensInventory({fetchImpl:async()=>{calls++;return p.response}}),error=>error.status===status&&error.httpStatus===status&&error.abortRetries===true&&(![429,503].includes(status)||error.retryDelayMs===7000))
 assert.equal(calls,1);assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1)
})
for(const header of ['cf-mitigated','x-amzn-waf-action'])test('First Citizens rejects explicit '+header+' HTTP200 before parsing source content',async()=>{
 const p=packet({headers:{[header]:' CHALLENGE '}});let calls=0
 await assert.rejects(runCurrentFirstCitizensInventory({fetchImpl:async()=>{calls++;return p.response}}),error=>error.accessChallenge===true&&error.httpStatus===200&&error.failureKind==='blocked_or_access_denied'&&error.abortRetries===true)
 assert.equal(calls,1);assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1)
})
for(const [label,properties]of [['foreign final identity',{url:'https://other.example/'}],['wrong MIME',{headers:{'content-type':'application/json'}}]])test('First Citizens disposes metadata rejection: '+label,async()=>{
 const p=packet(properties)
 await assert.rejects(runCurrentFirstCitizensInventory({fetchImpl:async()=>p.response}),/First Citizens/)
 assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1)
})
test('First Citizens owns and disposes a late fetch response after opaque caller cancellation',async()=>{
 const controller=new AbortController();let resolveFetch,started
 const begun=new Promise(resolve=>{started=resolve}),p=packet()
 const pending=runCurrentFirstCitizensInventory({signal:controller.signal,fetchImpl:()=>{started();return new Promise(resolve=>{resolveFetch=resolve})}})
 await begun;controller.abort(null);await assert.rejects(pending,error=>error===null)
 resolveFetch(p.response);await delay(20)
 assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1)
})
for(const reason of [null,Object.freeze({get message(){throw Error('caller reason is opaque')}})])test('First Citizens preserves exact caller cancellation during unread metadata cleanup',async()=>{
 const controller=new AbortController(),p=packet({status:403,cancel:async()=>{controller.abort(reason)}})
 await assert.rejects(runCurrentFirstCitizensInventory({signal:controller.signal,fetchImpl:async()=>p.response}),error=>error===reason)
 assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1)
})

const queueAfter=(steps,fn)=>{if(steps===0)fn();else queueMicrotask(()=>queueAfter(steps-1,fn))}
for(const steps of [1,2,3,4,5,6])test('First Citizens keeps a just-resolved response owned through caller boundary '+steps,async()=>{
 const controller=new AbortController(),reason=Object.freeze({boundary:steps}),p=packet();let calls=0
 await assert.rejects(runCurrentFirstCitizensInventory({signal:controller.signal,fetchImpl:()=>{
  calls++;queueAfter(steps,()=>controller.abort(reason));return p.response
 }}),error=>error===reason)
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(calls,1);assert.equal(p.stats.cancels,1)
})
