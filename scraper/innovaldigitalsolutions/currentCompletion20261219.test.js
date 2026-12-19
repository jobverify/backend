import fs from 'node:fs'
import assert from 'node:assert/strict'
import test,{mock} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {runCurrentInnoval} from './currentNative20261219.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url))))
const reasons=[Object.freeze({owner:'innoval-completion-caller'}),null,0]
async function controlled({entryPath,at,reason,expiry=false,denied=false}){
 let clock=0,calls=0,triggers=0,bodyReads=0,cancels=0
 const timer=mock.method(performance,'now',()=>clock),caller=new AbortController()
 const trigger=()=>{triggers++;if(expiry)clock=1001;else caller.abort(reason)}
 let attachment
 if(at==='attachment'){
  const original=Object.defineProperty
  attachment=mock.method(Object,'defineProperty',function(object,key,descriptor){
   const result=Reflect.apply(original,Object,[object,key,descriptor])
   if(Array.isArray(object)&&key==='nativeCollectionEvidence'&&descriptor.value?.source==='innovaldigitalsolutions'&&descriptor.value?.closing)trigger()
   return result
  })
 }
 const options={sourceTimeoutMs:1000,requestTimeoutMs:1000,requestIntervalMs:0,signal:caller.signal,fetchImpl:async(url,init)=>{
  calls++
  if(at==='close'&&calls===(denied?1:38))init.signal.addEventListener('abort',trigger,{once:true})
  if(denied)return{status:403,url,headers:new Headers({'content-type':'text/html'}),body:{getReader(){bodyReads++;throw Error('Denied body must not be read')},cancel(){cancels++;return Promise.resolve()}}}
  const p=fixture.originals[(calls-1)%19];assert.equal(url,p.url)
  return Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:200,headers:p.headers}),'url',{value:p.finalUrl})
 }}
 try{
  try{return{status:'fulfilled',value:await(entryPath==='public'?run(options):runCurrentInnoval(options)),calls,triggers,bodyReads,cancels}}
  catch(error){return{status:'rejected',error,calls,triggers,bodyReads,cancels}}
 }finally{attachment?.mock.restore();timer.mock.restore()}
}
for(const entryPath of['public','native']){
 for(const at of['attachment','close']){
  for(const reason of reasons)test('Innoval '+entryPath+' preserves exact '+String(reason)+' caller cancellation at '+at,async()=>{
   const result=await controlled({entryPath,at,reason});assert.equal(result.status,'rejected');assert.equal(result.error,reason);assert.equal(result.calls,38);assert.equal(result.triggers,1)
  })
  test('Innoval '+entryPath+' enforces the source deadline at '+at,async()=>{
   const result=await controlled({entryPath,at,expiry:true});assert.equal(result.status,'rejected');assert.equal(result.error?.name,'TimeoutError');assert.equal(result.calls,38);assert.equal(result.triggers,1)
  })
 }
 test('Innoval '+entryPath+' preserves timely HTTP denial across owner-close-only expiry',async()=>{
  const result=await controlled({entryPath,at:'close',denied:true,expiry:true});assert.equal(result.status,'rejected');assert.equal(result.error?.httpStatus,403);assert.equal(result.calls,1);assert.equal(result.triggers,1);assert.equal(result.bodyReads,0);assert.equal(result.cancels,1)
 })
 for(const reason of reasons)test('Innoval '+entryPath+' owner-close caller '+String(reason)+' takes precedence over timely denial',async()=>{
  const result=await controlled({entryPath,at:'close',denied:true,reason});assert.equal(result.status,'rejected');assert.equal(result.error,reason);assert.equal(result.calls,1);assert.equal(result.triggers,1);assert.equal(result.bodyReads,0);assert.equal(result.cancels,1)
 })
}
