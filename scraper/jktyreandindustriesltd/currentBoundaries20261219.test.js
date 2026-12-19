import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run,createJkTyreAndIndustriesLtdScraper} from './script.js'
import {captureCurrentOptions,createCurrentReader} from './currentRead20261219.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url))))
const originals=new Map(fixture.responses.map(packet=>[packet.url,packet]))
const corporate=fixture.responses[0].url,career=fixture.responses[1].url,jobsURL=fixture.responses[2].url,programmeURL=fixture.responses[3].url
const options={requestIntervalMs:0,now:()=> '2026-12-19T09:10:00.000Z'}
const readFixture=(change=()=>{})=>{
 const occurrences=new Map(),requests=[]
 return{requests,fetchImpl:async(url,init)=>{
  assert.ok(originals.has(url),'Only original published documents');requests.push({url,init})
  const count=(occurrences.get(url)??0)+1;occurrences.set(url,count)
  const packet=originals.get(url),text=Buffer.from(packet.bodyBase64,'base64').toString('utf8'),changed=change(url,count,text)
  return Object.defineProperties(new Response(changed??text,{status:packet.status,headers:packet.headers}),{url:{value:packet.finalURL},redirected:{value:packet.redirected}})
 }}
}
const rejectsOwned=async(promise,expected)=>promise.then(()=>assert.fail('Expected owned rejection'),actual=>assert.ok(actual===expected,'Exact caller/owned reason changed'))
const rejected=async(promise,pattern)=>promise.then(()=>assert.fail('Expected native contract rejection'),error=>{assert.ok(pattern.test(String(error?.message)),'Wrong bounded rejection: '+String(error?.name)+': '+String(error?.message).slice(0,300));return error})
const changed=(text,from,to)=>{assert.ok(text.includes(from),'Mutant must change a genuine original');return text.replaceAll(from,to)}
function flight(html,id,transform){
 let hits=0
 const output=html.replace(/<script([^>]*)>(self\.__next_f\.push\(([^]*?)\));?<\/script>/g,(full,attrs,call,argument)=>{
  const frame=JSON.parse(argument);if(frame[0]!==1||typeof frame[1]!=='string')return full
  const prefix=new RegExp('(^|\\n)'+id+':([^\\n]*)','g')
  frame[1]=frame[1].replace(prefix,(row,start,raw)=>{hits++;return start+id+':'+transform(raw)})
  return '<script'+attrs+'>self.__next_f.push('+JSON.stringify(frame)+')</script>'
 })
 assert.equal(hits,1,'Exactly one complete native model changed');return output
}
for(const[name,target,mutate,pattern]of[
 ['corporate careers handoff',corporate,text=>changed(text,'href="/career"','href="/other"'),/handoff/],
 ['career heading',career,text=>changed(text,'PEOPLE MARCHING MILES','OTHER PUBLICATION'),/identity/],
 ['career jobs handoff',career,text=>changed(text,'href="/career/jobs"','href="/other"'),/handoff/],
 ['empty declaration hidden',jobsURL,text=>changed(text,'<section class="bg-light-yellow">','<section hidden class="bg-light-yellow">'),/empty/],
 ['empty declaration handler',jobsURL,text=>changed(text,'<section class="bg-light-yellow">','<section onclick="unreviewed()" class="bg-light-yellow">'),/context|publication/],
 ['empty declaration text',jobsURL,text=>changed(text,'No Jobs Found','Vacancies Available'),/empty/],
 ['native whole page added child',jobsURL,text=>changed(text,'<section class="bg-light-yellow">','<p>New role</p><section class="bg-light-yellow">'),/publication/],
 ['complete selected Flight department',jobsURL,text=>flight(text,'12',raw=>changed(raw,'Human Resources','New Department')),/Flight model/],
 ['duplicate selected Flight key',jobsURL,text=>flight(text,'12',raw=>raw.replace('{','{"children":[], ')),/Duplicate decoded key/],
 ['unfiltered route changed',jobsURL,text=>flight(text,'0',raw=>{const model=JSON.parse(raw);model.c=['','career','jobs?key=Sales'];return JSON.stringify(model)}),/route/],
 ['native page reference changed',jobsURL,text=>flight(text,'6',raw=>changed(raw,'$L12','$L99')),/reference/],
 ['new native role route',jobsURL,text=>text.replace('</body>','<a href="/career/jobs/new-role">New role</a></body>'),/role\/application/],
 ['structured job beside empty state',jobsURL,text=>text.replace('</body>','<script type="application/ld+json">{"@type":"JobPosting","title":"New role"}</script></body>'),/contradicts/],
 ['whole reviewed programme',programmeURL,text=>text+'\n/* changed current programme */',/programme/],
])test(name+' cannot turn changed evidence into an empty-company result',async()=>{
 const io=readFixture((url,count,text)=>url===target?mutate(text):undefined)
 const error=await rejected(run({...options,fetchImpl:io.fetchImpl}),pattern)
 assert.equal(error.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
 assert.equal(error.nativeCollectionEvidence.authoritativeCompanyEmpty,false)
})
test('changed complete closing publication cannot silently retain opening empty evidence',async()=>{
 const io=readFixture((url,count,text)=>url===jobsURL&&count===2?changed(text,'No Jobs Found','New current jobs'):undefined)
 await rejected(run({...options,fetchImpl:io.fetchImpl}),/empty/);assert.equal(io.requests.length,7)
})
for(const reason of [null,0,Object.freeze({kind:'caller-owned'})]){
 test('caller priority over a later option getter '+String(reason),async()=>{
  const controller=new AbortController(),secondary=new Error('secondary'),input={signal:controller.signal}
  Object.defineProperty(input,'fetchPage',{enumerable:true,get(){controller.abort(reason);throw secondary}})
  await rejectsOwned(run(input),reason)
 })
 test('caller priority over an option descriptor trap '+String(reason),async()=>{
  const controller=new AbortController(),input=new Proxy({signal:controller.signal},{getOwnPropertyDescriptor(target,key){if(key==='fetchPage'){controller.abort(reason);throw new Error('descriptor secondary')}return Reflect.getOwnPropertyDescriptor(target,key)}})
  await rejectsOwned(createJkTyreAndIndustriesLtdScraper().run(input),reason)
 })
 test('caller priority at the final source cleanup '+String(reason),async()=>{
  const controller=new AbortController(),transport=readFixture(),originalSet=setTimeout,originalClear=clearTimeout
  let sourceTimer
  globalThis.setTimeout=(callback,ms,...args)=>{const timer=originalSet(callback,ms,...args);if(ms>30000)sourceTimer=timer;return timer}
  globalThis.clearTimeout=timer=>{originalClear(timer);if(timer===sourceTimer){controller.abort(reason);throw new Error('cleanup secondary')}}
  try{await rejectsOwned(run({...options,maxJobs:0,signal:controller.signal,fetchImpl:transport.fetchImpl}),reason)}
  finally{globalThis.setTimeout=originalSet;globalThis.clearTimeout=originalClear}
 })
}
test('option accessors are captured once from their actual owner',async()=>{
 const transport=readFixture(),counts=new Map(),defaults={...options,maxJobs:0,fetchImpl:transport.fetchImpl}
 for(const key of ['now','fetchImpl','maxJobs']){const value=defaults[key];Object.defineProperty(defaults,key,{enumerable:true,get(){assert.equal(this,defaults);counts.set(key,(counts.get(key)??0)+1);return value}})}
 await createJkTyreAndIndustriesLtdScraper(defaults).run()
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

for(const entry of ['public','factory-default','factory-call','reader'])test(entry+' enforces newly captured sourceBudgetMs before later getters',async()=>{
 const previous=Object.getOwnPropertyDescriptor(performance,'now');let time=0,later=0
 Object.defineProperty(performance,'now',{configurable:true,value:()=>time})
 const input={get sourceBudgetMs(){time=150;return 100},get now(){later++;throw new Error('late secondary')}}
 try{
  const operation=entry==='public'?()=>run(input):entry==='factory-default'?()=>createJkTyreAndIndustriesLtdScraper(input).run():entry==='factory-call'?()=>createJkTyreAndIndustriesLtdScraper().run(input):async()=>createCurrentReader(captureCurrentOptions({},input),new Set([corporate]))
  await assert.rejects(operation(),error=>error?.name==='TimeoutError');assert.equal(later,0)
 }finally{if(previous)Object.defineProperty(performance,'now',previous);else delete performance.now}
})
test('explicit sourceTimeoutMs keeps precedence over its unused alias',async()=>{
 const previous=Object.getOwnPropertyDescriptor(performance,'now');let time=0,later=0
 Object.defineProperty(performance,'now',{configurable:true,value:()=>time});const secondary=new Error('timely secondary')
 const input={sourceTimeoutMs:1000,get sourceBudgetMs(){time=150;return 100},get now(){later++;throw secondary}}
 try{await rejectsOwned(run(input),secondary);assert.equal(later,1)}finally{if(previous)Object.defineProperty(performance,'now',previous);else delete performance.now}
})
for(const reason of [null,0,Object.freeze({source:'caller'})])test('effective alias cannot replace caller reason '+String(reason),async()=>{
 const controller=new AbortController(),input={signal:controller.signal,get sourceBudgetMs(){controller.abort(reason);return -1}}
 await rejectsOwned(run(input),reason)
})
test('a public status403 is retained before a throwing URL getter and no body is read',async()=>{
 const sample=synthetic({status:403,urlGet(){throw new Error('metadata secondary')}})
 const reader=createCurrentReader(captureCurrentOptions({},{fetchImpl:()=>sample.response}),new Set([corporate]))
 try{await assert.rejects(reader.read(corporate,'html'),error=>error?.status===403);assert.equal(reader.receipts[0].status,403);assert.equal(sample.counts().readCount,0);assert.equal(sample.counts().cancelCount,1)}finally{reader.close()}
})
test('mixed legacy and current transports are rejected before any fetch',async()=>{
 let reads=0;await rejected(run({fetchText:()=>{reads++},fetchImpl:()=>{reads++}}),/cannot be mixed/);assert.equal(reads,0)
})
test('no audit observer can delay success beyond the source deadline',async()=>{
 const io=readFixture();await assert.rejects(run({...options,fetchImpl:io.fetchImpl,sourceTimeoutMs:1000,onAudit:()=>new Promise(()=>{})}),error=>error?.name==='TimeoutError');assert.equal(io.requests.length,8)
})
