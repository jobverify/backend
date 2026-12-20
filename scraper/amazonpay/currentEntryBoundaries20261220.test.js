import test from 'node:test'
import assert from 'node:assert/strict'
import {createConfiguredPublicRead} from './currentPublicRead20261220.js'
const url="https://www.amazon.jobs/en/search?base_query=Amazon%20Pay&normalized_country_code%5B%5D=IND",opaque=Object.freeze({owner:'source-reader-caller'}),statuses=[401,403,429,301]
const caught=async fn=>{try{await fn()}catch(value){return{value}}assert.fail('Expected owned rejection')}
const bodyProbe=()=>{const counts={reads:0,cancels:0};return{counts,body:{getReader(){counts.reads++;throw Error('Terminal entity must remain unread')},cancel(){counts.cancels++;return Promise.resolve()}}}}
for(const status of statuses)test('observed '+status+' survives unavailable headers with incomplete receipt',async()=>{
 const probe=bodyProbe();let statusesRead=0,headersRead=0
 const response={get status(){statusesRead++;return status},url,redirected:false,get headers(){headersRead++;throw Error('Unavailable header proof')},body:probe.body}
 const result=await caught(()=>createConfiguredPublicRead({fetchImpl:()=>response,requestIntervalMs:0}).readPage(url))
 assert.equal(result.value.status,status);assert.equal(result.value.nativeResponseReceipt.status,status);assert.equal(result.value.nativeResponseReceipt.bodyNotRead,true);assert.equal(result.value.nativeResponseReceipt.metadataComplete,false);assert.equal(statusesRead,1);assert.equal(headersRead,1);assert.deepEqual(probe.counts,{reads:0,cancels:1})
})
for(const reason of ['deadline',null,0,false,opaque])test('status boundary stops later metadata '+String(reason),async t=>{
 let clock=0,headers=0;const controller=new AbortController(),probe=bodyProbe();t.mock.method(performance,'now',()=>clock)
 const response={get status(){if(reason==='deadline')clock=10001;else controller.abort(reason);return 403},get headers(){headers++;throw Error('No later getter')},body:probe.body}
 const result=await caught(()=>createConfiguredPublicRead({signal:controller.signal,fetchImpl:()=>response,requestIntervalMs:0}).readPage(url))
 if(reason==='deadline')assert.equal(result.value?.name,'TimeoutError');else assert.equal(result.value,reason)
 assert.equal(headers,0);assert.deepEqual(probe.counts,{reads:0,cancels:1})
})
for(const reason of [null,0,false,opaque])for(const throws of [false,true])test('fetch option abort before later option '+String(reason)+' throwing='+throws,()=>{
 const controller=new AbortController();let later=0,transport=0,result
 try{createConfiguredPublicRead({signal:controller.signal,get fetchImpl(){controller.abort(reason);if(throws)throw Error('Secondary fetch getter');return()=>{transport++}},get requestIntervalMs(){later++;throw Error('Later interval getter')}})}catch(value){result={value}}
 assert.ok(result);assert.equal(result.value,reason);assert.equal(later,0);assert.equal(transport,0)
})
for(const reason of [null,0,opaque])test('interval option throwing abort preserves exact caller '+String(reason),()=>{
 const controller=new AbortController();let result
 try{createConfiguredPublicRead({signal:controller.signal,fetchImpl:()=>{},get requestIntervalMs(){controller.abort(reason);throw Error('Secondary interval failure')}})}catch(value){result={value}}
 assert.ok(result);assert.equal(result.value,reason)
})
for(const status of [200,403])for(const mode of ['deadline',null,0,opaque])test('headers boundary retains timely status or caller '+status+'/'+String(mode),async t=>{
 let clock=0,later=0;const controller=new AbortController(),probe=bodyProbe();t.mock.method(performance,'now',()=>clock)
 const response={status,get headers(){if(mode==='deadline')clock=10001;else controller.abort(mode);return{get(){later++;throw Error('No header method after expired getter')}}},url,redirected:false,body:probe.body}
 const result=await caught(()=>createConfiguredPublicRead({signal:controller.signal,fetchImpl:()=>response,requestIntervalMs:0}).readPage(url))
 if(mode==='deadline'){if(status===403)assert.equal(result.value?.status,403);else assert.equal(result.value?.name,'TimeoutError')}else assert.equal(result.value,mode)
 assert.equal(later,0);assert.deepEqual(probe.counts,{reads:0,cancels:1})
})
test('header method getter abort stops invocation and preserves caller',async()=>{
 const controller=new AbortController(),probe=bodyProbe();let calls=0
 const response={status:200,headers:{get get(){controller.abort(opaque);return()=>{calls++;throw Error('No method invocation')}}},url,redirected:false,body:probe.body}
 const result=await caught(()=>createConfiguredPublicRead({signal:controller.signal,fetchImpl:()=>response,requestIntervalMs:0}).readPage(url))
 assert.equal(result.value,opaque);assert.equal(calls,0);assert.deepEqual(probe.counts,{reads:0,cancels:1})
})
test('ordinary current HTML response remains acquired without inventory assertion',async()=>{
 let calls=0;const response=Object.defineProperties(new Response('<html><body>Public page</body></html>',{headers:{'content-type':'text/html'}}),{url:{value:url},redirected:{value:false}})
 const reader=createConfiguredPublicRead({fetchImpl:()=>{calls++;return response},requestIntervalMs:0}),result=await reader.readPage(url)
 assert.equal(calls,1);assert.equal(result.status,200);assert.equal(result.html,'<html><body>Public page</body></html>');assert.equal(reader.packets.length,1);assert.equal(reader.packets[0].bodyBase64,Buffer.from(result.html).toString('base64'))
})
