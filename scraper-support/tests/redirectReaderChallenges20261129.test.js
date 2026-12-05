import assert from 'node:assert/strict'
import test from 'node:test'
import {createCurrentReader as cybertech} from '../../scraper/cybertechsystemsandsoftware/currentRead20261119.js'
import {createCurrentReader as pena4} from '../../scraper/pena4techsolutions/currentRead20261119.js'
import {createCurrentReader as winman} from '../../scraper/winmansoftware/currentRead20261119.js'

const url='https://careers.example.org/declared-native-role'
function packet(status,headers={},identity=url){
 const stats={reads:0,cancels:0};let done=false
 const reader={async read(){stats.reads++;if(done)return{done:true};done=true;return{done:false,value:Buffer.from('<p>Declared public carrier</p>')}},async cancel(){stats.cancels++},releaseLock(){}}
 return{stats,response:{status,url:identity,redirected:false,headers:new Headers({'content-type':'text/html','location':url+'/',...headers}),body:{getReader:()=>reader,cancel:reader.cancel}}}
}
for(const[name,create,status]of[['CyberTech',cybertech,301],['Pena4',pena4,302],['WINMAN',winman,301]]){
 for(const header of ['cf-mitigated','x-amzn-waf-action'])test(name+' preserves an explicit '+header+' denial on its permitted redirect',async context=>{
  const p=packet(status,{[header]:' challenge '})
  const io=create({requestIntervalMs:0,fetchImpl:async()=>p.response},value=>value===url);context.after(()=>io.close())
  await assert.rejects(io.read(url,{allowRedirect:true}),error=>error.httpStatus===status&&error.accessChallenge===true&&error.abortRetries===true&&error.failureKind==='blocked_or_access_denied')
  assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1)
  const audit=io.stats().originalResponses;assert.equal(audit.length,1);assert.equal(audit[0].status,status);assert.equal(audit[0].bodyComplete,false)
 })
 test(name+' retains the exact permitted ordinary redirect without following it',async context=>{
  const p=packet(status,{'cf-ray':'benign-observation'});let requests=0
  const io=create({requestIntervalMs:0,fetchImpl:async(requested,init)=>{requests++;assert.equal(requested,url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');return p.response}},value=>value===url);context.after(()=>io.close())
  const result=await io.read(url,{allowRedirect:true});assert.equal(result.status,status);assert.equal(result.headers.location,url+'/');assert.equal(result.text,'<p>Declared public carrier</p>');assert.equal(requests,1)
 })
 test(name+' continues rejecting a redirect without explicit permission',async context=>{
  const p=packet(status),io=create({requestIntervalMs:0,fetchImpl:async()=>p.response},value=>value===url);context.after(()=>io.close())
  await assert.rejects(io.read(url),error=>error.httpStatus===status);assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1)
 })
 test(name+' keeps denial detection on an ordinary HTTP200 path',async context=>{
  const p=packet(200,{'cf-mitigated':'challenge'}),io=create({requestIntervalMs:0,fetchImpl:async()=>p.response},value=>value===url);context.after(()=>io.close())
  await assert.rejects(io.read(url),error=>error.accessChallenge===true&&error.httpStatus===200);assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1)
 })
 test(name+' retains benign HTTP200 content',async context=>{
  const p=packet(200),io=create({requestIntervalMs:0,fetchImpl:async()=>p.response},value=>value===url);context.after(()=>io.close())
  assert.equal((await io.read(url)).text,'<p>Declared public carrier</p>')
 })
 test(name+' checks original response identity before interpreting challenge metadata',async context=>{
  const p=packet(status,{'cf-mitigated':'challenge'},'https://foreign.example/'),io=create({requestIntervalMs:0,fetchImpl:async()=>p.response},value=>value===url);context.after(()=>io.close())
  await assert.rejects(io.read(url,{allowRedirect:true}),error=>/identity|redirect/.test(error.message)&&!error.accessChallenge);assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1)
 })
 test(name+' preserves an opaque pre-aborted caller reason before I/O',()=>{
  const controller=new AbortController(),reason=Object.freeze({caller:name});controller.abort(reason);let requests=0
  assert.throws(()=>create({signal:controller.signal,requestIntervalMs:0,fetchImpl:async()=>{requests++;return packet(200).response}},()=>true),error=>error===reason);assert.equal(requests,0)
 })
}
