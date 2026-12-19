import fs from 'node:fs'
import assert from 'node:assert/strict'
import test,{mock} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {runCurrentInnspark} from './currentNative20261117.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url))))
async function completion({entry='public',boundary='audit',mode='deadline',reason,status}={}){
 let clock=0,calls=0,triggered=0,bodyReads=0,lastSignal
 const timer=mock.method(performance,'now',()=>clock),caller=new AbortController(),define=Object.defineProperty
 const trigger=()=>{triggered++;if(mode==='deadline')clock=10001;else caller.abort(reason)}
 const audit=boundary==='audit'?mock.method(Object,'defineProperty',function(target,key,descriptor){const result=Reflect.apply(define,this,[target,key,descriptor]);if(key==='nativeCollectionEvidence'&&descriptor.value?.originalModels)trigger();return result}):null
 const options={sourceTimeoutMs:10000,requestIntervalMs:0,signal:caller.signal,fetchImpl:async(url,init)=>{
  calls++;const packet=fixture.originals[(calls-1)%14];assert.equal(url,packet.requestedURL)
  if(boundary==='cleanup'&&(status?calls===1:calls===28)){lastSignal=init.signal;lastSignal.addEventListener('abort',trigger,{once:true})}
  if(status)return{status,url,headers:new Headers({'content-type':'text/html'}),body:{getReader(){bodyReads++;throw Error('Denied entity must remain unread')},cancel:async()=>{}}}
  return Reflect.apply(define,Object,[new Response(Buffer.from(packet.bodyBase64,'base64'),{status:packet.status,headers:packet.headers}),'url',{value:packet.finalURL}])
 }}
 try{try{return{value:await(entry==='public'?run(options):runCurrentInnspark(options)),calls,triggered,bodyReads,lastSignalAborted:lastSignal?.aborted}}catch(error){return{error,calls,triggered,bodyReads,lastSignalAborted:lastSignal?.aborted}}}
 finally{audit?.mock.restore();timer.mock.restore()}
}
for(const entry of['public','native'])for(const boundary of['audit','cleanup']){
 test('Innspark '+entry+' final '+boundary+' must not return after its source deadline',async()=>{
  const result=await completion({entry,boundary});assert.equal(result.triggered,1);assert.equal(result.calls,28);assert.equal(result.error?.name,'TimeoutError');if(boundary==='cleanup')assert.equal(result.lastSignalAborted,true)
 })
 for(const reason of[Object.freeze({owner:'innspark-final-caller'}),null,0])test('Innspark '+entry+' final '+boundary+' retains exact caller '+String(reason),async()=>{
  const result=await completion({entry,boundary,mode:'caller',reason});assert.equal(result.triggered,1);assert.equal(result.calls,28);assert.equal(result.error,reason)
 })
}
test('Innspark timely HTTP remains primary when failed-return owner cleanup alone expires',async()=>{
 const result=await completion({boundary:'cleanup',status:403});assert.equal(result.calls,1);assert.equal(result.triggered,1);assert.equal(result.bodyReads,0);assert.equal(result.error?.httpStatus,403);assert.equal(result.error?.failureKind,'blocked_or_access_denied')
})
for(const reason of[Object.freeze({owner:'innspark-error-close-caller'}),null,0])test('Innspark caller wins over HTTP during failed-return cleanup '+String(reason),async()=>{
 const result=await completion({boundary:'cleanup',status:403,mode:'caller',reason});assert.equal(result.calls,1);assert.equal(result.triggered,1);assert.equal(result.bodyReads,0);assert.equal(result.error,reason)
})
