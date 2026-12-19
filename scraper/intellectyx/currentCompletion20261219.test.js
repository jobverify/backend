import fs from 'node:fs'
import test,{mock} from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {runCurrentIntellectyx} from './currentNative20261219.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url))))
const never=()=>new Promise(()=>{}),entries=[['public',run],['native',runCurrentIntellectyx]]
const reasons=[['object',Object.freeze({owner:'final Intellectyx caller'})],['null',null],['zero',0]]

async function collect(operation,{audit,cleanup,reason,status=200}={}){
 let clock=0,calls=0,triggered=0,ownedAbort=0,signals=0,cancels=0,entityReads=0
 const caller=new AbortController(),other=new AbortController(),define=Object.defineProperty,pm=mock.method(performance,'now',()=>clock)
 // Only the final array audit attachment has originalModels. Fixture response
 // construction and the earlier inventory/observation attachments are untouched.
 const dm=audit?mock.method(Object,'defineProperty',(object,key,descriptor)=>{
  const result=define(object,key,descriptor)
  if(Array.isArray(object)&&key==='nativeCollectionEvidence'&&descriptor.value?.source==='intellectyx'&&descriptor.value.originalModels){
   triggered++;if(audit==='deadline')clock=1500;else caller.abort(reason)
  }
  return result
 }):null
 const options={sourceTimeoutMs:1000,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async(url,init)=>{
  calls++;if(cleanup&&(calls===14||status!==200))init.signal.addEventListener('abort',()=>{ownedAbort++;if(cleanup==='deadline')clock=1500;else caller.abort(reason)},{once:true})
  if(status!==200)return{url,status,headers:new Headers({'content-type':'text/html'}),body:{getReader(){entityReads++;throw Error('Denied entity must stay unread')},cancel(){cancels++;return never()}}}
  const p=fixture.originals[(calls-1)%7];assert.equal(url,p.url)
  return define(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
 }}
 define(options,'signal',{get(){signals++;return signals===1?caller.signal:other.signal}})
 try{
  let result
  try{result={value:await operation(options)}}catch(error){result={error}}
  return{...result,calls,triggered,ownedAbort,signals,cancels,entityReads,callerAborted:caller.signal.aborted}
 }finally{dm?.mock.restore();pm.mock.restore()}
}

for(const [name,operation]of entries){
 test('Intellectyx '+name+' result checks the source clock after final audit assembly',async()=>{
  const result=await collect(operation,{audit:'deadline'})
  assert.equal(result.error?.name,'TimeoutError');assert.equal(result.calls,14);assert.equal(result.triggered,1);assert.equal(result.signals,1)
 })
 for(const [kind,reason]of reasons)test('Intellectyx '+name+' final audit preserves exact '+kind+' caller cancellation',async()=>{
  const result=await collect(operation,{audit:'caller',reason})
  assert.ok(Object.hasOwn(result,'error'));assert.equal(result.error,reason);assert.equal(result.calls,14);assert.equal(result.triggered,1);assert.equal(result.signals,1)
 })
 for(const [kind,reason]of reasons)test('Intellectyx '+name+' owned close preserves exact '+kind+' caller cancellation',async()=>{
  const result=await collect(operation,{cleanup:'caller',reason})
  assert.ok(Object.hasOwn(result,'error'));assert.equal(result.error,reason);assert.equal(result.calls,14);assert.equal(result.ownedAbort,1);assert.equal(result.callerAborted,true);assert.equal(result.signals,1)
 })
 test('Intellectyx '+name+' owned close rechecks the source clock before successful return',async()=>{
  const result=await collect(operation,{cleanup:'deadline'})
  assert.equal(result.error?.name,'TimeoutError');assert.equal(result.calls,14);assert.equal(result.ownedAbort,1);assert.equal(result.signals,1)
 })
 for(const status of [401,403,429])test('Intellectyx '+name+' timely '+status+' survives source-only expiry during final close',async()=>{
  const result=await collect(operation,{status,cleanup:'deadline'})
  assert.equal(result.error?.httpStatus,status);assert.equal(result.error?.failureKind,'blocked_or_access_denied');assert.equal(result.calls,1);assert.equal(result.ownedAbort,1);assert.equal(result.cancels,1);assert.equal(result.entityReads,0);assert.equal(result.signals,1)
 })
 for(const [kind,reason]of reasons)test('Intellectyx '+name+' '+kind+' caller at failed close outranks an admitted denial',async()=>{
  const result=await collect(operation,{status:403,cleanup:'caller',reason})
  assert.ok(Object.hasOwn(result,'error'));assert.equal(result.error,reason);assert.equal(result.calls,1);assert.equal(result.ownedAbort,1);assert.equal(result.cancels,1);assert.equal(result.entityReads,0);assert.equal(result.signals,1)
 })
 test('Intellectyx '+name+' ordinary owned close retains the original incomplete observation',async()=>{
  const result=await collect(operation),inventory=readInventoryEvidence(result.value)
  assert.equal(result.value.length,0);assert.equal(result.calls,14);assert.equal(result.signals,1);assert.equal(inventory.status,'discovery-only');assert.equal(inventory.listingComplete,false);assert.equal(inventory.reportedTotal,null);assert.equal(inventory.lifecycleCleanupAllowed,false)
 })
}
