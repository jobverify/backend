import fs from 'node:fs'
import test,{mock} from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {run} from './nativeData20261115.js'
import {dispatchCurrentKuku} from './currentNative20261219.js'
const direct=options=>dispatchCurrentKuku(options,()=>{throw Error('Current deployment expected')}),fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-discovery-20261219.json.gz',import.meta.url)))),byURL=new Map(fixture.originals.map(p=>[p.url,p]))
const cases=[],check=(name,fn)=>cases.push({name,fn})
async function controlled(entry,at,reason,expiry=false,denied=false){
 let clock=0,calls=0,triggers=0;const timer=mock.method(performance,'now',()=>clock),caller=new AbortController(),trigger=()=>{triggers++;if(expiry)clock=1001;else caller.abort(reason)}
 let attachment
 if(at==='attachment'){const original=Object.defineProperties;Object.defineProperties=function(object,descriptors){const value=Reflect.apply(original,Object,[object,descriptors]);if(Array.isArray(object)&&descriptors.nativeCollectionEvidence?.value?.source==='kukufm')trigger();return value};attachment=()=>{Object.defineProperties=original}}
 try{let result;try{result={jobs:await entry({signal:caller.signal,sourceTimeoutMs:1000,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async(url,init)=>{
  calls++;if(at==='close'&&calls===(denied?1:46))init.signal.addEventListener('abort',trigger,{once:true})
  if(denied)return{status:403,url,headers:new Headers({'content-type':'text/html'}),body:{cancel:async()=>{}}}
  const p=byURL.get(url);assert.ok(p);return Object.defineProperties(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),{url:{value:p.finalURL},redirected:{value:false}})
 }})}}catch(error){result={error}}return{...result,calls,triggers}}
 finally{attachment?.();timer.mock.restore()}
}
for(const entry of[run,direct])for(const at of['attachment','close']){
 for(const reason of[Object.freeze({owner:'final completion'}),null,false,0,'','cancelled'])check(entry.name+' exact final '+at+' caller '+String(reason),async()=>{const r=await controlled(entry,at,reason);assert.ok(Object.hasOwn(r,'error'));assert.equal(r.error,reason);assert.equal(r.calls,46);assert.equal(r.triggers,1)})
 check(entry.name+' final '+at+' enforces absolute source deadline',async()=>{const r=await controlled(entry,at,null,true);assert.equal(r.error?.name,'TimeoutError');assert.equal(r.calls,46);assert.equal(r.triggers,1)})
}
for(const entry of[run,direct]){
 check(entry.name+' timely403 survives owner-disposal-only expiry',async()=>{const r=await controlled(entry,'close',null,true,true);assert.equal(r.error?.httpStatus,403);assert.equal(r.calls,1);assert.equal(r.triggers,1)})
 for(const reason of[Object.freeze({owner:'denied close'}),null,false,0,''])check(entry.name+' denied ownerclose preserves exact '+String(reason),async()=>{const r=await controlled(entry,'close',reason,false,true);assert.equal(r.error,reason);assert.equal(r.calls,1);assert.equal(r.triggers,1)})
}
if(process.env.KUKU_COMPLETION_CASE!==undefined){const index=Number(process.env.KUKU_COMPLETION_CASE);assert.ok(Number.isInteger(index)&&cases[index]);test(cases[index].name,cases[index].fn)}
else test('all40 final completion boundaries in isolated768MiB processes',()=>{
 assert.equal(cases.length,40)
 const results=[]
 for(let i=0;i<cases.length;i++){const env={...process.env,KUKU_COMPLETION_CASE:String(i)};delete env.NODE_TEST_CONTEXT;const r=spawnSync(process.execPath,['--max-old-space-size=768','--import',new URL('../../reports/scraper-fixes-20261218/kukufm/network-forbidden.mjs',import.meta.url).href,'--test','--test-concurrency=1',fileURLToPath(import.meta.url)],{encoding:'utf8',env,maxBuffer:1024*1024});results.push({index:i,name:cases[i].name,status:r.status,stdout:r.stdout,stderr:r.stderr});fs.writeFileSync(new URL('../../reports/scraper-fixes-20261218/kukufm/completion-case-results.json',import.meta.url),JSON.stringify(results,null,2));assert.equal(r.status,0,cases[i].name+'\n'+r.stdout+'\n'+r.stderr);assert.ok(r.stdout.includes(cases[i].name)&&/tests\s+1\b/.test(r.stdout),'Exactly one named boundary must actually execute')}
})
