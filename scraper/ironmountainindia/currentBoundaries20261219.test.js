import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run,createIronMountainIndiaScraper} from './script.js'
import {captureCurrentOptions,createCurrentReader} from './currentRead20261219.js'
import {sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url))))
const originals=new Map(fixture.responses.map(packet=>[packet.url,packet]))
const corporate=fixture.responses[0].url,india=fixture.responses[10].url,firstDetail=fixture.responses[13].url
const firstId='5A1F396977E146999645E805A0AEDFE2'
const responseFor=(packet,body=Buffer.from(packet.bodyBase64,'base64'))=>{
 const response=new Response(body,{status:packet.status,headers:packet.headers})
 Object.defineProperties(response,{url:{value:packet.finalURL},redirected:{value:packet.redirected}})
 return response
}
const options={requestIntervalMs:0,now:()=> '2026-12-19T08:35:00.000Z'}
const readFixture=(change=()=>{})=>{
 const occurrences=new Map(),requests=[]
 return{requests,fetchImpl:async(url,init)=>{
  assert.ok(originals.has(url),'uncaptured request forbidden');requests.push({url,init})
  const count=(occurrences.get(url)??0)+1;occurrences.set(url,count)
  const packet=originals.get(url),body=change(url,count,Buffer.from(packet.bodyBase64,'base64').toString())
  return responseFor(packet,body===undefined?undefined:Buffer.from(body))
 }}
}
const rejectsOwned=async(promise,expected)=>promise.then(()=>assert.fail('Expected owned rejection'),actual=>assert.equal(actual,expected))

for(const [name,mutate] of [
 ['different detail country',dto=>{dto.country='Singapore'}],
 ['different complete description',dto=>{dto.description+=' Changed native criterion.'}],
 ['unknown full DTO field',dto=>{dto.unreviewedField=true}],
 ['hidden native criteria',dto=>{dto.html_description='<div hidden>'+dto.html_description+'</div>'}],
 ['active native criteria handler',dto=>{dto.html_description=dto.html_description.replace('<p>','<p onclick="unreviewed()">')}],
 ['different assigned native office',dto=>{dto.city='Chennai'}],
 ['native deleted marker',dto=>{dto.deleted_at='2026-12-18T12:00:00Z'}],
 ['closed full native criteria',dto=>{dto.html_description='<p>This position is closed.</p>'+dto.html_description}],
])test(name+' is retained as a held original without discarding the other five roles',async()=>{
 const transport=readFixture((url,count,text)=>{if(url===firstDetail){const dto=JSON.parse(text);mutate(dto);return JSON.stringify(dto)}})
 const jobs=await run({...options,fetchImpl:transport.fetchImpl})
 assert.equal(jobs.length,5);assert.equal(jobs.nativeCollectionEvidence.observations.length,14)
 const held=jobs.nativeCollectionEvidence.observations.find(row=>row.id===firstId)
 assert.equal(held.qualified,false);assert.ok(held.sourceNativeDetail);assert.match(held.reason,/conflict|unknown|criteria/)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
for(const [name,change,pattern] of [
 ['corporate handoff substitution',(url,count,text)=>url===corporate?text.replaceAll('href="https://ironmountain.jobs/"','href="https://example.invalid/jobs/"'):undefined,/handoff/],
 ['whole reviewed programme change',(url,count,text)=>url===fixture.responses[3].url?text+'\n/* unknown */':undefined,/programme/],
 ['public board account change',(url,count,text)=>url===fixture.responses[1].url?text.replace('ironmountain-jobs','other-jobs'):undefined,/configuration/],
 ['closing raw listing membership change',(url,count,text)=>{if(url===india&&count===2){const data=JSON.parse(text);data.jobs.reverse();return JSON.stringify(data)}},/closing/],
 ['closing complete DTO change',(url,count,text)=>{if(url===firstDetail&&count===2){const data=JSON.parse(text);data.date_updated='2026-12-18T14:49:45Z';return JSON.stringify(data)}},/closing/],
 ['duplicate JSON key',(url,count,text)=>url===india?text.replace('{','{"jobs":[],'):undefined,/Duplicate decoded key/],
])test(name+' cannot produce a qualified current result',async()=>{
 const transport=readFixture(change)
 await assert.rejects(run({...options,fetchImpl:transport.fetchImpl}),pattern)
})
test('an explicit lower detail budget preserves every listing original and both cohorts',async()=>{
 const transport=readFixture(),jobs=await run({...options,maxJobs:0,fetchImpl:transport.fetchImpl})
 assert.equal(jobs.length,0);assert.equal(transport.requests.length,24)
 assert.equal(jobs.nativeCollectionEvidence.observations.length,14)
 assert.equal(jobs.nativeCollectionEvidence.heldRecordCount,14)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
for(const reason of [null,0,Object.freeze({kind:'caller-owned'})]){
 test('caller priority over a later option getter '+String(reason),async()=>{
  const controller=new AbortController(),secondary=new Error('secondary'),input={signal:controller.signal}
  Object.defineProperty(input,'fetchPage',{enumerable:true,get(){controller.abort(reason);throw secondary}})
  await rejectsOwned(run(input),reason)
 })
 test('caller priority over an option descriptor trap '+String(reason),async()=>{
  const controller=new AbortController(),input=new Proxy({signal:controller.signal},{getOwnPropertyDescriptor(target,key){if(key==='fetchPage'){controller.abort(reason);throw new Error('descriptor secondary')}return Reflect.getOwnPropertyDescriptor(target,key)}})
  await rejectsOwned(createIronMountainIndiaScraper().run(input),reason)
 })
 test('caller priority at the final source cleanup '+String(reason),async()=>{
  const controller=new AbortController(),transport=readFixture(),originalSet=setTimeout,originalClear=clearTimeout
  let sourceTimer
  globalThis.setTimeout=(callback,ms,...args)=>{const timer=originalSet(callback,ms,...args);if(ms>60000)sourceTimer=timer;return timer}
  globalThis.clearTimeout=timer=>{originalClear(timer);if(timer===sourceTimer){controller.abort(reason);throw new Error('cleanup secondary')}}
  try{await rejectsOwned(run({...options,maxJobs:0,signal:controller.signal,fetchImpl:transport.fetchImpl}),reason)}
  finally{globalThis.setTimeout=originalSet;globalThis.clearTimeout=originalClear}
 })
}
test('option accessors are captured once from their actual owner',async()=>{
 const transport=readFixture(),counts=new Map(),defaults={...options,maxJobs:0,fetchImpl:transport.fetchImpl}
 for(const key of ['now','fetchImpl','maxJobs']){const value=defaults[key];Object.defineProperty(defaults,key,{enumerable:true,get(){assert.equal(this,defaults);counts.set(key,(counts.get(key)??0)+1);return value}})}
 await createIronMountainIndiaScraper(defaults).run()
 assert.deepEqual([...counts],[['fetchImpl',1],['now',1],['maxJobs',1]])
})

const synthetic=(hooks={})=>{
 const status=hooks.status??200,bytes=new TextEncoder().encode('<p>owned bytes</p>')
 let readCount=0,cancelCount=0,releaseCount=0
 const reader={read(){readCount++;return hooks.read?.(readCount)??Promise.resolve(readCount===1?{done:false,value:bytes}:{done:true})},cancel(){cancelCount++},releaseLock(){releaseCount++}}
 const response={get status(){return hooks.statusGet?.()??status},get url(){return hooks.urlGet?.()??corporate},redirected:false,
  get headers(){return hooks.headersGet?.()??new Headers({'content-type':'text/html'})},
  get body(){return hooks.bodyGet?.()??{getReader(){return hooks.getReader?.(reader)??reader},cancel(){cancelCount++}}}}
 return{response,counts:()=>({readCount,cancelCount,releaseCount})}
}
for(const stage of ['fetch','global-fetch-getter','status','url','headers','body','getReader','read']){
 for(const elapsed of [90,120,150])test(stage+' rejects at the original request deadline after '+elapsed+'ms',async()=>{
  const previous=Object.getOwnPropertyDescriptor(performance,'now'),fetchDescriptor=Object.getOwnPropertyDescriptor(globalThis,'fetch')
  let time=0
  Object.defineProperty(performance,'now',{configurable:true,value:()=>time})
  const secondary=new Error('stage failed'),act=()=>{time=elapsed;throw secondary},hooks={}
  const mapping={status:'statusGet',url:'urlGet',headers:'headersGet',body:'bodyGet',getReader:'getReader',read:'read'}
  if(mapping[stage])hooks[mapping[stage]]=act
  const sample=synthetic(hooks),fetchImpl=stage==='fetch'?act:()=>sample.response
  if(stage==='global-fetch-getter')Object.defineProperty(globalThis,'fetch',{configurable:true,get:act})
  const context=captureCurrentOptions({},{sourceTimeoutMs:1500,requestTimeoutMs:120,requestIntervalMs:0,...(stage==='global-fetch-getter'?{}:{fetchImpl})})
  const reader=createCurrentReader(context,new Set([corporate]))
  try{
   if(elapsed<120)await rejectsOwned(reader.read(corporate,'html'),secondary)
   else await assert.rejects(reader.read(corporate,'html'),error=>error?.name==='TimeoutError')
  }finally{reader.close();if(previous)Object.defineProperty(performance,'now',previous);else delete performance.now;Object.defineProperty(globalThis,'fetch',fetchDescriptor)}
 })
}
test('a timely denial retains ownership if later URL metadata exceeds the request deadline',async()=>{
 const previous=Object.getOwnPropertyDescriptor(performance,'now');let time=0
 Object.defineProperty(performance,'now',{configurable:true,value:()=>time})
 const sample=synthetic({status:451,urlGet(){time=150;throw new Error('late URL')}})
 const reader=createCurrentReader(captureCurrentOptions({},{sourceTimeoutMs:1500,requestTimeoutMs:120,fetchImpl:()=>sample.response}),new Set([corporate]))
 try{await assert.rejects(reader.read(corporate,'html'),error=>error.status===451&&error.failureKind==='blocked_or_access_denied');assert.equal(sample.counts().readCount,0)}
 finally{reader.close();if(previous)Object.defineProperty(performance,'now',previous);else delete performance.now}
})
test('the remaining source budget bounds an uncooperative initial transport',async()=>{
 const reader=createCurrentReader(captureCurrentOptions({},{sourceTimeoutMs:60,requestTimeoutMs:15000,fetchImpl:()=>new Promise(()=>{})}),new Set([corporate]))
 const started=performance.now()
 try{await assert.rejects(reader.read(corporate,'html'),error=>error?.name==='TimeoutError');assert.ok(performance.now()-started<500)}finally{reader.close()}
})
test('late native transport settlement is canceled after a request timeout',async()=>{
 let resolveFetch,cancels=0
 const reader=createCurrentReader(captureCurrentOptions({},{sourceTimeoutMs:1500,requestTimeoutMs:20,fetchImpl:()=>new Promise(resolve=>{resolveFetch=resolve})}),new Set([corporate]))
 try{
  await assert.rejects(reader.read(corporate,'html'),error=>error?.name==='TimeoutError')
  resolveFetch({body:{cancel(){cancels++}}});await new Promise(resolve=>setImmediate(resolve))
  assert.equal(cancels,1)
 }finally{reader.close()}
})

test('a newly known source budget expires before any later option getter',async()=>{
 const previous=Object.getOwnPropertyDescriptor(performance,'now');let time=0,later=0
 Object.defineProperty(performance,'now',{configurable:true,value:()=>time})
 const input={get sourceTimeoutMs(){time=150;return 100},get requestTimeoutMs(){later++;throw new Error('later option')}}
 try{await assert.rejects(run(input),error=>error?.name==='TimeoutError');assert.equal(later,0)}
 finally{if(previous)Object.defineProperty(performance,'now',previous);else delete performance.now}
})
for(const stage of ['Buffer.concat','base64 encoding','UTF8 decoding','UTF8 roundtrip']){
 for(const elapsed of [90,120,150])test(stage+' error retains the original request deadline at '+elapsed+'ms',async()=>{
  const previous=Object.getOwnPropertyDescriptor(performance,'now'),originalConcat=Buffer.concat,originalToString=Buffer.prototype.toString,
   originalDecode=TextDecoder.prototype.decode,originalFrom=Buffer.from
  const sample=synthetic(),secondary=new Error('byte processing failed');let time=0,hits=0
  Object.defineProperty(performance,'now',{configurable:true,value:()=>time})
  const act=()=>{hits++;time=elapsed;throw secondary}
  if(stage==='Buffer.concat')Buffer.concat=act
  if(stage==='base64 encoding')Buffer.prototype.toString=function(encoding,...rest){return encoding==='base64'?act():Reflect.apply(originalToString,this,[encoding,...rest])}
  if(stage==='UTF8 decoding')TextDecoder.prototype.decode=act
  if(stage==='UTF8 roundtrip')Buffer.from=function(value,...rest){return value==='<p>owned bytes</p>'?act():Reflect.apply(originalFrom,this,[value,...rest])}
  const reader=createCurrentReader(captureCurrentOptions({},{sourceTimeoutMs:1500,requestTimeoutMs:120,fetchImpl:()=>sample.response}),new Set([corporate]))
  try{
   if(elapsed<120)await rejectsOwned(reader.read(corporate,'html'),secondary)
   else await assert.rejects(reader.read(corporate,'html'),error=>error?.name==='TimeoutError')
   assert.equal(hits,1)
  }finally{
   reader.close();Buffer.concat=originalConcat;Buffer.prototype.toString=originalToString;TextDecoder.prototype.decode=originalDecode;Buffer.from=originalFrom
   if(previous)Object.defineProperty(performance,'now',previous);else delete performance.now
  }
 })
}
test('source completion cannot return success after its final timer cleanup overruns the absolute budget',async()=>{
 const previous=Object.getOwnPropertyDescriptor(performance,'now'),originalSet=setTimeout,originalClear=clearTimeout
 let time=0,sourceTimer
 Object.defineProperty(performance,'now',{configurable:true,value:()=>time})
 globalThis.setTimeout=(callback,ms,...args)=>{const timer=originalSet(callback,ms,...args);if(ms===1500)sourceTimer=timer;return timer}
 globalThis.clearTimeout=timer=>{originalClear(timer);if(timer===sourceTimer){time=1500;throw new Error('late cleanup')}}
 const transport=readFixture()
 try{await assert.rejects(run({...options,maxJobs:0,sourceTimeoutMs:1500,fetchImpl:transport.fetchImpl}),error=>error?.name==='TimeoutError')}
 finally{globalThis.setTimeout=originalSet;globalThis.clearTimeout=originalClear;if(previous)Object.defineProperty(performance,'now',previous);else delete performance.now}
})
