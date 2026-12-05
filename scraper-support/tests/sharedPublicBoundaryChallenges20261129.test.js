import assert from 'node:assert/strict'
import test from 'node:test'
import {runPublicCollection} from '../../scraper/skyscanner/publicBoundary.js'
import {withCurrentPublicProbe} from '../../scraper/aurobindopharma/publicProbe.js'
const url='https://declared-public-careers.example.test/careers'
const families=[
 {name:'collection',sources:['skyscanner','canva','atherenergy','bnpparibas'],run:(source,mode,produce,operation,options={})=>runPublicCollection(source,options,io=>operation({read:target=>mode==='response'?io.fetchPage(target,produce):io.read(target,()=>produce(target))}))},
 {name:'probe',sources:['avasoft','aurobindopharma','byjus','affordmed'],run:(source,mode,produce,operation,options={})=>withCurrentPublicProbe(source,{...options,...(mode==='response'?{fetchImpl:produce}:{fetchPage:produce})},operation)},
]
const denied=(source,error)=>error?.accessChallenge===true&&error.status>=100&&error.httpStatus===error.status&&error.abortRetries===true&&error.softFailure===true&&error.lifecycleCleanupAllowed===false&&error.sourceScopeComplete===false&&error.failureKind===(source==='skyscanner'?'public_access_denied':'blocked_or_access_denied')
for(const family of families)for(const source of family.sources)for(const status of[200,503])for(const header of['cf-mitigated','x-amzn-waf-action'])test(family.name+' '+source+' raw HTTP'+status+' '+header+' keeps source denial before body decoding',async()=>{
 let calls=0,reads=0,cancels=0
 await assert.rejects(family.run(source,'response',async target=>{
  calls++;return{url:target,status,headers:new Headers({'content-type':'application/octet-stream',[header]:' CHALLENGE ','retry-after':'6'}),body:{cancel(){cancels++;return new Promise(()=>{})}},text(){reads++;throw Error('unread')},arrayBuffer(){reads++;throw Error('unread')}}
 },io=>io.read(url)),error=>denied(source,error)&&error.status===status&&(status!==503||error.retryDelayMs===6000))
 assert.equal(calls,1);assert.equal(reads,0);assert.equal(cancels,1)
})
for(const family of families)for(const source of family.sources)for(const header of['cf-mitigated','x-amzn-waf-action'])test(family.name+' '+source+' complete injected200 '+header+' retains native denial without touching its body',async()=>{
 let calls=0,reads=0
 await assert.rejects(family.run(source,'packet',async target=>{
  calls++;return{url:target,status:200,headers:{[header]:'challenge'},get body(){reads++;throw Error('undecoded')},get html(){reads++;throw Error('undecoded')}}
 },io=>io.read(url)),error=>denied(source,error)&&error.status===200)
 assert.equal(calls,1);assert.equal(reads,0)
})
for(const family of families)for(const source of family.sources)test(family.name+' '+source+' ordinary200 preserves the complete original public body',async()=>{
 let calls=0
 const page=await family.run(source,'response',async target=>{
  calls++;return Object.defineProperty(new Response('<h1>Original native carrier</h1>',{headers:{'content-type':'text/html','cf-mitigated':'not-challenge','x-amzn-waf-action':'challenge-extra'}}),'url',{value:target})
 },io=>io.read(url))
 assert.equal(calls,1);assert.equal(page.status,200);assert.equal(page.url,url)
 assert.equal(page.body??page.html,'<h1>Original native carrier</h1>')
})
for(const family of families)test(family.name+' stops a second same-host path using the first typed200 denial object',async()=>{
 const source=family.sources[0];let calls=0,first
 await assert.rejects(family.run(source,'response',async target=>{
  calls++;return{url:target,status:200,headers:new Headers({'cf-mitigated':'challenge'}),body:{cancel(){}}}
 },async io=>{
  await assert.rejects(io.read(url),error=>{first=error;return denied(source,error)})
  await assert.rejects(io.read(url+'/next'),error=>error===first)
  throw first
 }),error=>error===first)
 assert.equal(calls,1)
})
for(const family of families)for(const reason of[null,Object.freeze({get message(){throw Error('Opaque caller reason inspected')}})])test(family.name+' challenge disposal retains exact '+(reason===null?'null':'opaque')+' caller cancellation',async()=>{
 const source=family.sources[0],caller=new AbortController();let rejected=false,cancels=0
 try{await family.run(source,'response',async target=>({url:target,status:200,headers:new Headers({'cf-mitigated':'challenge'}),body:{cancel(){cancels++;caller.abort(reason);return new Promise(()=>{})}}}),io=>io.read(url),{signal:caller.signal})}catch(error){rejected=true;assert.equal(error,reason)}
 assert.equal(rejected,true);assert.equal(cancels,1)
})
for(const family of families)test(family.name+' foreign200 packet cannot gain same-origin challenge authority',async()=>{
 const source=family.sources[0],produce=async()=>({url:url+'/foreign',status:200,headers:{'cf-mitigated':'challenge'},body:'Foreign native carrier',html:'Foreign native carrier'})
 if(family.name==='probe')await assert.rejects(family.run(source,'packet',produce,io=>io.read(url)),error=>error.accessChallenge!==true)
 else{const page=await family.run(source,'packet',produce,io=>io.read(url));assert.equal(page.url,url+'/foreign')}
})
