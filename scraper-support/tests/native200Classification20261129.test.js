import assert from 'node:assert/strict'
import test from 'node:test'
import {createCurrentReader as ajna} from '../../scraper/ajnalens/currentRead20261120.js'
import {createCurrentReader as cribl} from '../../scraper/cribl/currentRead20261120.js'
import {createCurrentReader as cyntexa} from '../../scraper/cyntexa/currentRead20261120.js'
import {createCurrentReader as nice} from '../../scraper/niceactimize/currentRead20261120.js'
import {createCurrentReader as simplify} from '../../scraper/simplify3xsoftware/currentRead20261120.js'
import {createCurrentReader as comcast} from '../../scraper/comcastindia/currentRead20261120.js'
import {createCurrentReader as lonza} from '../../scraper/lonza.workday/currentRead20261120.js'
const url='https://careers.example.org/current-native-document'
const sources=[['AjnaLens',ajna,true],['Cribl',cribl,true],['Cyntexa',cyntexa,true],['NICE Actimize',nice,true],['Simplify3x',simplify,true],['Comcast unchanged control',comcast,false],['Lonza unchanged control',lonza,false]]
function packet(headers={}){
 const stats={reads:0,cancels:0,releases:0};let done=false
 const reader={async read(){stats.reads++;if(done)return{done:true};done=true;return{done:false,value:Buffer.from('<p>Native published document</p>')}},async cancel(){stats.cancels++},releaseLock(){stats.releases++}}
 return{stats,response:{url,status:200,redirected:false,headers:new Headers({'content-type':'text/html',...headers}),body:{getReader:()=>reader,cancel:reader.cancel}}}
}
for(const[name,create,annotatesMIME]of sources){
 for(const header of ['cf-mitigated','x-amzn-waf-action'])test(name+' preserves the typed explicit HTTP200 '+header+' denial before parsing or reading an entity',async()=>{
  const p=packet({[header]:' \tChAlLeNgE\t '}),io=create({requestIntervalMs:0,fetchImpl:async()=>p.response},value=>value===url)
  try{
   await assert.rejects(io.read(url),error=>error.httpStatus===200&&error.status===200&&error.accessChallenge===true&&error.failureKind==='blocked_or_access_denied'&&error.softFailure===true&&error.upstreamOutage===true&&error.abortRetries===true&&error.nativeHttpStatus===undefined&&error.requestedUrl===url&&error.responseUrl===url&&error.lifecycleCleanupAllowed===false&&error.sourceScopeComplete===false)
   assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1);assert.equal(io.isDenied(url),true);assert.equal(io.stats().originalResponses[0].bodyComplete,false)
  }finally{io.close()}
 })
 test(name+' preserves a normal original HTTP200 body with challenge-like header values',async()=>{
  const p=packet({'cf-mitigated':'challenge-extra','x-amzn-waf-action':'not-challenge'}),io=create({requestIntervalMs:0,fetchImpl:async()=>p.response},value=>value===url)
  try{const result=await io.read(url);assert.equal(result.text,'<p>Native published document</p>');assert.equal(result.status,200);assert.equal(p.stats.reads,2);assert.equal(p.stats.cancels,0);assert.equal(p.stats.releases,1);assert.equal(io.isDenied(url),false);assert.equal(io.stats().originalResponses[0].bodyComplete,true)}finally{io.close()}
 })
 test(name+' keeps its existing genuine HTTP200 MIME failure policy',async()=>{
  const p=packet({'content-type':'application/octet-stream'}),io=create({requestIntervalMs:0,fetchImpl:async()=>p.response},value=>value===url)
  try{
   await assert.rejects(io.read(url),error=>/native MIME changed/.test(error.message)&&error.accessChallenge!==true&&(annotatesMIME?error.failureKind==='parser_or_contract_error'&&error.nativeHttpStatus===200:error.failureKind===undefined&&error.nativeHttpStatus===undefined))
   assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1);assert.equal(io.isDenied(url),false)
  }finally{io.close()}
 })
 test(name+' keeps exact opaque pre-aborted caller cancellation before any HTTP operation',()=>{
  const caller=new AbortController(),reason=Object.freeze({get accessChallenge(){throw Error('opaque caller metadata was inspected')},get message(){throw Error('opaque caller message was inspected')}});caller.abort(reason);let calls=0,rejected=false
  try{create({signal:caller.signal,requestIntervalMs:0,fetchImpl:async()=>{calls++;return packet().response}},()=>true)}catch(error){rejected=true;assert.equal(error,reason)}assert.equal(rejected,true);assert.equal(calls,0)
 })
}
