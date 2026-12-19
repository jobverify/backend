import test from'node:test'
import assert from'node:assert/strict'
import fs from'node:fs'
import{gunzipSync}from'node:zlib'
import{runCurrentAmicable}from'./currentScreenloop.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/native-20261218.json.gz',import.meta.url))))
const response=p=>Object.defineProperty(new Response(p.html,{status:p.status,headers:p.headers}),'url',{value:p.url})
function replay(edit,options={}){
 const reads=[];let audit
 return{reads,get audit(){return audit},run:()=>runCurrentAmicable({now:()=>fixture.capturedAt,requestIntervalMs:0,...options,onAudit:value=>{audit=value;return options.onAudit?.(value)},fetchImpl:async(url,init)=>{
  const p=fixture.packets.find(p=>p.url===url);assert.ok(p,'Only genuine captured routes '+url)
  assert.equal(init.method,'GET');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'manual');reads.push(url)
  return edit?.(p,reads.length)??response(p)
 }})}
}
const busy=milliseconds=>{const until=performance.now()+milliseconds;while(performance.now()<until){/* Deliberate synchronous work prevents timeout timer delivery. */}}

for(const status of[401,403,429])test('Amicable unreadable HTTP '+status+' detail stops before body acquisition and disposes the response',async()=>{
 let acquired=0,disposed=0
 const io=replay(p=>p.url.includes('/job_posts/')?{status,url:p.url,headers:new Headers(p.headers),body:{getReader(){acquired++;throw Error('Denied response body unreadable')},async cancel(){disposed++}}}:undefined)
 await assert.rejects(io.run(),e=>e.status===status&&e.publicReadFailure===true&&e.abortRetries===true)
 assert.equal(io.reads.length,8);assert.equal(acquired,0);assert.equal(disposed,1);assert.equal(io.audit,undefined)
})

test('Amicable failed rejection cleanup cannot replace a known HTTP403',async()=>{
 let disposed=0
 const io=replay(p=>({status:403,url:p.url,headers:new Headers(p.headers),body:{getReader(){throw Error('Body must not be acquired')},async cancel(){disposed++;throw Error('Cleanup failed')}}}))
 await assert.rejects(io.run(),e=>e.status===403&&e.publicReadFailure===true)
 assert.equal(io.reads.length,1);assert.equal(disposed,1)
})

test('Amicable synchronous fetch cannot finish acquisition after the monotonic source deadline',async()=>{
 let acquired=0,disposed=0
 const io=replay(p=>{busy(50);return{status:200,url:p.url,headers:new Headers(p.headers),body:{getReader(){acquired++;throw Error('Expired body must not be acquired')},async cancel(){disposed++}}}},{timeoutMs:10})
 await assert.rejects(io.run(),e=>e.name==='TimeoutError')
 assert.equal(io.reads.length,1);assert.equal(acquired,0);assert.equal(disposed,1);assert.equal(io.audit,undefined)
})

test('Amicable synchronous body work cannot outrun the source deadline through immediate microtasks',async()=>{
 let disposed=0,released=0,bodyReads=0
 const io=replay(p=>({status:200,url:p.url,headers:new Headers(p.headers),body:{getReader(){return{async read(){bodyReads++;busy(50);return{done:false,value:Buffer.from(p.html)}},async cancel(){disposed++},releaseLock(){released++}}}}}),{timeoutMs:10})
 await assert.rejects(io.run(),e=>e.name==='TimeoutError')
 assert.equal(io.reads.length,1);assert.equal(bodyReads,1);assert.equal(disposed,1);assert.equal(released,1);assert.equal(io.audit,undefined)
})

test('Amicable monotonic per-request expiry applies even before a timeout callback is delivered',async t=>{
 const now=performance.now.bind(performance);let offset=0,disposed=0,acquired=0
 t.mock.method(performance,'now',()=>now()+offset)
 const io=replay(p=>{offset+=30001;return{status:200,url:p.url,headers:new Headers(p.headers),body:{getReader(){acquired++;throw Error('Expired request body must not be acquired')},async cancel(){disposed++}}}})
 await assert.rejects(io.run(),e=>e.name==='TimeoutError'&&e.publicReadFailure===true)
 assert.equal(io.reads.length,1);assert.equal(acquired,0);assert.equal(disposed,1);assert.equal(io.audit,undefined)
})

test('Amicable exact caller cancellation wins over elapsed source and request budgets',async t=>{
 const now=performance.now.bind(performance);let offset=0,disposed=0
 t.mock.method(performance,'now',()=>now()+offset)
 const controller=new AbortController(),reason=Object.freeze({caller:'expired-transport'})
 const io=replay(p=>{offset+=300001;controller.abort(reason);return{status:200,url:p.url,headers:new Headers(p.headers),body:{async cancel(){disposed++}}}},{signal:controller.signal})
 await assert.rejects(io.run(),e=>e===reason)
 assert.equal(io.reads.length,1);assert.equal(disposed,1);assert.equal(io.audit,undefined)
})

test('Amicable rejects a wrong MIME before acquiring an unreadable success body',async()=>{
 let disposed=0,acquired=0
 const io=replay(p=>({status:200,url:p.url,headers:new Headers({'content-type':'application/json'}),body:{getReader(){acquired++;throw Error('Wrong MIME body unreadable')},async cancel(){disposed++}}}))
 await assert.rejects(io.run(),e=>e.publicReadFailure===true&&/MIME/.test(e.message))
 assert.equal(io.reads.length,1);assert.equal(acquired,0);assert.equal(disposed,1)
})

for(const [stage,offsetMs]of[['request-fetch',30001],['request-body',30001],['source-fetch',300001]])test('Amicable expired '+stage+' rejection preserves timeout classification',async t=>{
 const now=performance.now.bind(performance);let offset=0,disposed=0
 t.mock.method(performance,'now',()=>now()+offset)
 const io=replay(p=>{
  if(stage!=='request-body'){offset+=offsetMs;throw Error('Transport failed after elapsed budget')}
  return{status:200,url:p.url,headers:new Headers(p.headers),body:{getReader(){return{async read(){offset+=offsetMs;throw Error('Body failed after elapsed budget')},async cancel(){disposed++},releaseLock(){}}}}}
 })
 await assert.rejects(io.run(),e=>e.name==='TimeoutError'&&e.publicReadFailure===true)
 assert.equal(io.reads.length,1);assert.equal(io.audit,undefined)
 if(stage==='request-body')assert.equal(disposed,1)
})
