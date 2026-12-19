import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {DETAIL_URL} from './nativeInventory.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data-20261218/current-native.json.gz',import.meta.url))))
const firstDeniedIndex=fixture.findIndex(p=>p.requestedUrl===DETAIL_URL)+1
const source=(status,{nativeResponse=false,controller,reason,abortOnResponse=false,abortOnCancel=false,poisonBody=false}={})=>{
 const pages=structuredClone(fixture),calls=[],stats={bodyReads:0,cancels:0};let denied=false
 const read=async(url,init={})=>{
  const index=pages.findIndex(p=>p.requestedUrl===url&&p.method===(init.method??'GET')&&p.requestBody===(init.body??null));assert.ok(index>=0,'Only genuine captured request '+url)
  const packet=pages.splice(index,1)[0];calls.push({url,body:init.body??null})
  if(url===DETAIL_URL&&!denied){
   denied=true;if(abortOnResponse)controller.abort(reason)
   const response={url,status,headers:new Headers({'content-type':'text/html','retry-after':'60'})}
   if(nativeResponse)Object.defineProperty(response,'body',{get(){return{getReader(){stats.bodyReads++;throw Error('denied body is unreadable')},cancel(){stats.cancels++;if(abortOnCancel)controller.abort(reason);return Promise.reject(Error('denied body cleanup failed'))}}}})
   else Object.defineProperty(response,'body',{get(){stats.bodyReads++;if(poisonBody)throw Error('denied body is unreadable');return'Forbidden'}})
   return response
  }
  if(!nativeResponse)return packet
  const response=new Response(packet.body,{status:packet.status,headers:packet.headers});Object.defineProperty(response,'url',{value:packet.url});return response
 }
 return{read,calls,stats}
}
const blocked=(status,error)=>error.httpStatus===status&&error.status===status&&error.requestedUrl===DETAIL_URL&&error.responseUrl===DETAIL_URL&&error.failureKind==='blocked_or_access_denied'&&error.abortRetries===true&&error.sourceScopeComplete===false&&error.lifecycleCleanupAllowed===false
for(const status of[401,403,429]){
 test('late injected native '+status+' stops at first denied detail before touching its unreadable body',async()=>{
  const io=source(status,{poisonBody:true});await assert.rejects(run({fetchPage:io.read}),e=>blocked(status,e));assert.equal(io.calls.length,firstDeniedIndex);assert.equal(io.stats.bodyReads,0)
 })
 test('late default native '+status+' retains denial before body acquisition and does not continue origin',async()=>{
  const io=source(status,{nativeResponse:true}),previous=globalThis.fetch;globalThis.fetch=io.read
  try{await assert.rejects(run(),e=>blocked(status,e));assert.equal(io.calls.length,firstDeniedIndex);assert.equal(io.stats.bodyReads,0)}finally{globalThis.fetch=previous}
 })
 test('registered source preserves late '+status+' and cannot invoke fallback or retry the origin',async()=>{
  const provider=getScraperCatalog().find(p=>p.source==='licious'),io=source(status,{poisonBody:true});let recoveryReads=0
  const poison=()=>{recoveryReads++;throw Error('Unexpected generic recovery after native denial')}
  await assert.rejects(createCatalogScraper(provider).run({fetchPage:io.read,softFailureRecovery:{fetchImpl:poison},emptyOnlyRecovery:{fetchImpl:poison}}),e=>blocked(status,e))
  assert.equal(io.calls.length,firstDeniedIndex);assert.equal(io.stats.bodyReads,0);assert.equal(recoveryReads,0)
 })
 test('caller opaque frozen reason wins a late '+status+' response',async()=>{
  const controller=new AbortController(),reason=Object.freeze({cancelled:'late-native-denial',status}),io=source(status,{controller,reason,abortOnResponse:true,poisonBody:true})
  await assert.rejects(run({fetchPage:io.read,signal:controller.signal}),e=>e===reason);assert.equal(io.calls.length,firstDeniedIndex);assert.equal(io.stats.bodyReads,0)
 })
 test('caller cancellation during '+status+' body disposal preserves exact reason and immediate stop',async()=>{
  const controller=new AbortController(),reason=Object.freeze({cancelled:'native-denial-disposal',status}),io=source(status,{nativeResponse:true,controller,reason,abortOnCancel:true}),previous=globalThis.fetch;globalThis.fetch=io.read
  try{await assert.rejects(run({signal:controller.signal}),e=>e===reason);assert.equal(io.calls.length,firstDeniedIndex);assert.equal(io.stats.bodyReads,0);assert.equal(io.stats.cancels,1)}finally{globalThis.fetch=previous}
 })
}
