import assert from 'node:assert/strict'
import test,{mock} from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {runCurrentKale} from './currentNative20261219.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-20261219.json.gz',import.meta.url))))
const response=p=>Object.defineProperties(new Response(p.bodyBase64?Buffer.from(p.bodyBase64,'base64'):null,{status:p.status,headers:p.headers}),{url:{value:p.finalURL},redirected:{value:p.redirected}})
test('default metadata path reaches the actual observed403 once without reading denial body or claiming inventory',async()=>{
 let calls=0,bodyReads=0
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async(url,init)=>{
  const p=fixture.originals[calls++];assert.equal(url,p.url);assert.equal(init.method,'GET');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'manual');assert.equal(init.body,undefined)
  const r=response(p);if(p.status===403)Object.defineProperty(r,'body',{value:{getReader(){bodyReads++;throw Error('Denial entity must not be read')},cancel:async()=>{}}});return r
 }}),e=>{assert.equal(e.status,403);assert.equal(e.nativeCollectionEvidence.sourceScopeComplete,false);assert.equal(e.nativeCollectionEvidence.lifecycleCleanupAllowed,false);assert.equal(e.nativeCollectionEvidence.companyIndiaTotal,null);assert.equal(e.nativeCollectionEvidence.originals.length,3);return true})
 assert.equal(calls,4);assert.equal(bodyReads,0)
})
for(const reason of[Object.freeze({caller:'opaque'}),null,false,0,'cancelled'])test('transport getter cancellation wins: '+String(reason),async()=>{
 const c=new AbortController();let calls=0,next=0
 await assert.rejects(run({signal:c.signal,get fetchText(){c.abort(reason);return false},get fetchImpl(){next++;return async()=>{calls++}}}),e=>Object.is(e,reason));assert.equal(calls,0);assert.equal(next,0)
})
test('uncancelled invalid metadata transport is rejected without network',async()=>{
 await assert.rejects(run({fetchImpl:false}),TypeError)
})
for(const entry of [run,runCurrentKale])for(const status of[401,403,429])test(entry.name+' holds late native '+status+' without consuming entity or continuing',async()=>{
 let calls=0,reads=0
 await assert.rejects(entry({requestIntervalMs:0,fetchImpl:async url=>{
  const p=fixture.originals[calls++];assert.equal(url,p.url)
  if(calls<4)return response(p)
  return{status,url,headers:new Headers({'content-type':'application/json'}),body:{getReader(){reads++;throw Error('Unreadable denial body')},cancel:async()=>{}}}
 }}),e=>e.httpStatus===status&&e.abortRetries&&e.nativeCollectionEvidence.originals.length===3&&e.nativeCollectionEvidence.sourceScopeComplete===false)
 assert.equal(calls,4);assert.equal(reads,0)
})
for(const[index,payload]of[[0,'<script>unknown()</script>'],[1,'<iframe hidden src="https://other.example/jobs"></iframe>'],[1,'<img hidden src="x" onerror="unknown()">'],[2,';globalThis.unreviewed=true;']])test('changed whole current prefix '+index+' holds with exact rejected original',async()=>{
 let calls=0,changed
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async url=>{
  const p=fixture.originals[calls],at=calls++;assert.equal(url,p.url)
  if(at!==index)return response(p)
  changed=Buffer.from(p.bodyBase64,'base64').toString()+payload
  return response({...p,bodyBase64:Buffer.from(changed).toString('base64')})
 }}),e=>{assert.match(e.message,/complete original current prefix changed/);assert.equal(e.nativeCollectionEvidence.originals.at(-1).body,changed);assert.equal(e.nativeCollectionEvidence.lifecycleCleanupAllowed,false);return true});assert.equal(calls,index+1)
})
for(const reason of[Object.freeze({cancel:'close'}),null,false,0,''])for(const entry of[run,runCurrentKale])test(entry.name+' owner close preserves '+String(reason)+' caller reason over denial',async()=>{
 const caller=new AbortController();let calls=0
 await assert.rejects(entry({signal:caller.signal,requestIntervalMs:0,fetchImpl:async(url,init)=>{
  calls++;init.signal.addEventListener('abort',()=>caller.abort(reason),{once:true})
  return{status:403,url,headers:new Headers({'content-type':'text/html'}),body:{cancel:async()=>{}}}
 }}),e=>Object.is(e,reason));assert.equal(calls,1)
})
test('mixed explicit body-only and metadata transports reject before either transport',async()=>{
 let calls=0;const f=()=>{calls++};await assert.rejects(run({fetchText:f,fetchImpl:f}),TypeError);assert.equal(calls,0)
})
test('a hypothetical configuration200 cannot establish inventory or zero',async()=>{
 let calls=0
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async url=>{
  const p=fixture.originals[calls++];assert.equal(url,p.url)
  return calls===4?response({...p,status:200,bodyBase64:Buffer.from('<html>Available</html>').toString('base64'),headers:{'content-type':'text/html'}}):response(p)
 }}),e=>{assert.match(e.message,/listing\/country\/criteria contract remains unqualified/);assert.equal(e.nativeCollectionEvidence.observedRecordCount,null);assert.equal(e.nativeCollectionEvidence.publicInventoryComplete,false);return true});assert.equal(calls,4)
})
for(const entry of[run,runCurrentKale])for(const deadline of['source','request'])test(entry.name+' late successful body retains '+deadline+' timeout',async()=>{
 let clock=0,calls=0,bodyReads=0;const timer=mock.method(performance,'now',()=>clock)
 try{await assert.rejects(entry({sourceTimeoutMs:deadline==='source'?100:1000,requestTimeoutMs:100,requestIntervalMs:0,fetchImpl:async url=>{
  calls++;return{status:200,url,headers:new Headers({'content-type':'text/html'}),body:{getReader(){return{async read(){bodyReads++;clock=150;return{done:false,value:Buffer.from('late')}} ,cancel:async()=>{},releaseLock(){}}},cancel:async()=>{}}}
 }}),e=>e.name==='TimeoutError');assert.equal(calls,1);assert.equal(bodyReads,1)}finally{timer.mock.restore()}
})
for(const entry of[run,runCurrentKale])for(const reason of[Object.freeze({caller:'final-audit'}),null,false,0,''])test(entry.name+' final failure audit preserves caller '+String(reason),async()=>{
 const caller=new AbortController();let calls=0,triggers=0;const define=Object.defineProperty,hook=mock.method(Object,'defineProperty',function(object,key,descriptor){
  const result=Reflect.apply(define,Object,[object,key,descriptor]);if(key==='nativeCollectionEvidence'&&descriptor.value?.source==='kalelogistics'){triggers++;caller.abort(reason)}return result
 })
 try{await assert.rejects(entry({signal:caller.signal,requestIntervalMs:0,fetchImpl:async url=>{calls++;return{status:403,url,headers:new Headers({'content-type':'text/html'}),body:{cancel:async()=>{}}}}}),e=>Object.is(e,reason));assert.equal(calls,1);assert.equal(triggers,1)}finally{hook.mock.restore()}
})
test('unreviewed redirects never produce a follow-up request',async()=>{
 let calls=0;await assert.rejects(run({requestIntervalMs:0,fetchImpl:async url=>{calls++;return{status:301,url,headers:new Headers({location:'https://other.example/careers'}),body:{cancel:async()=>{}}}}}),e=>e.failureKind==='parser_or_contract_error');assert.equal(calls,1)
})
