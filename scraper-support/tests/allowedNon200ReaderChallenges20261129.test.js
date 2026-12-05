import assert from 'node:assert/strict'
import test from 'node:test'
import {createCurrentReader as elitmus} from '../../scraper/elitmus/currentRead20261120.js'
import {createCurrentReader as empower} from '../../scraper/empower/currentRead20261120.js'
import {createCurrentReader as island} from '../../scraper/island/currentRead20261120.js'
import {createCurrentReader as meetrecord} from '../../scraper/meetrecord/currentRead20261120.js'
import {createCurrentReader as man} from '../../scraper/mantruckandbus.workday/currentRead20261120.js'
import {createCurrentReader as sattva} from '../../scraper/sattvamedia/currentRead20261120.js'
import {createCurrentReader as swym} from '../../scraper/swym/currentRead20261120.js'

const url='https://careers.example.org/declared-native',optional=[200,202,401,402,403,404,406,407,410,429,451,500,502,503,504]
// These are the actual caller option sets, traced in each current source. Only
// the supplied HTTP response below is adversarial; no publisher program runs.
const sources=[['eLitmus',elitmus,'application',optional],['Empower',empower,'html',[200,301,302,307,308]],['Island',island,'application',optional],['MeetRecord',meetrecord,'application',optional],['MAN Truck and Bus',man,'application',optional],['Sattva Media',sattva,'application',optional],['Swym',swym,'application',[301,308]]]
function packet(status,headers={}){
 const stats={reads:0,cancels:0,releases:0};let done=false
 const reader={async read(){stats.reads++;if(done)return{done:true};done=true;return{done:false,value:Buffer.from('<p>Original declared entity</p>')}},async cancel(){stats.cancels++},releaseLock(){stats.releases++}}
 return{stats,response:{url,status,redirected:false,headers:new Headers({'content-type':'text/html','retry-after':'3',location:url+'/target',...headers}),body:{getReader:()=>reader,cancel:reader.cancel}}}
}
for(const[name,create,kind,allowedStatuses]of sources){
 for(const header of ['cf-mitigated','x-amzn-waf-action'])test(name+' rejects explicit '+header+' metadata on every current allowed non200 before reading its body',async()=>{
  const statuses=allowedStatuses.includes(404)?[404,...allowedStatuses.filter(status=>status!==200&&status!==404)]:allowedStatuses.filter(status=>status!==200)
  for(const status of statuses){
   const p=packet(status,{[header]:' \tChAlLeNgE\t '});let calls=0
   const io=create({requestIntervalMs:0,fetchImpl:async(requested,init)=>{calls++;assert.equal(requested,url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');return p.response}},value=>value===url)
   try{
    await assert.rejects(io.read(url,{kind,allowedStatuses}),error=>error.httpStatus===status&&error.status===status&&error.accessChallenge===true&&error.failureKind==='blocked_or_access_denied'&&error.abortRetries===true&&error.requestedUrl===url&&error.responseUrl===url&&error.contentType==='text/html'&&error.lifecycleCleanupAllowed===false&&error.sourceScopeComplete===false&&([429,503].includes(status)?error.retryDelayMs===3000:error.retryDelayMs===undefined))
    assert.equal(calls,1);assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1);assert.equal(io.isDenied(url),true)
    const receipt=io.stats().originalResponses[0];assert.equal(receipt.status,status);assert.equal(receipt.bodyComplete,false);assert.equal(receipt.headers[header],'ChAlLeNgE');assert.equal(io.stats().decodedBytes,0)
   }finally{io.close()}
  }
 })
 test(name+' preserves ordinary entities for its complete actual current allowed-status set',async()=>{
  for(const status of allowedStatuses){
   const p=packet(status,{'cf-mitigated':'challenge-extra','x-amzn-waf-action':'not-challenge'}),io=create({requestIntervalMs:0,fetchImpl:async()=>p.response},value=>value===url)
   try{const result=await io.read(url,{kind,allowedStatuses});assert.equal(result.status,status);assert.equal(result.text,'<p>Original declared entity</p>');assert.equal(result.headers.location,url+'/target');assert.equal(p.stats.reads,2);assert.equal(p.stats.cancels,0);assert.equal(p.stats.releases,1);assert.equal(io.stats().originalResponses[0].bodyComplete,true)}finally{io.close()}
  }
 })
 test(name+' retains exact pre-aborted caller cancellation before a public read',()=>{
  const controller=new AbortController();controller.abort(null);let calls=0,rejected=false
  try{create({signal:controller.signal,requestIntervalMs:0,fetchImpl:async()=>{calls++;return packet(200).response}},()=>true)}catch(error){rejected=true;assert.equal(error,null)}assert.equal(rejected,true);assert.equal(calls,0)
 })
 for(const header of ['cf-mitigated','x-amzn-waf-action'])test(name+' retains the typed upstream denial when a challenge is carried by HTTP200 '+header,async()=>{
  const p=packet(200,{[header]:'challenge'}),io=create({requestIntervalMs:0,fetchImpl:async()=>p.response},value=>value===url)
  try{
   await assert.rejects(io.read(url),error=>error.httpStatus===200&&error.accessChallenge===true&&error.failureKind==='blocked_or_access_denied'&&error.softFailure===true&&error.upstreamOutage===true&&error.abortRetries===true&&error.nativeHttpStatus===undefined)
   assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1);assert.equal(io.stats().originalResponses[0].bodyComplete,false);assert.equal(io.isDenied(url),true)
  }finally{io.close()}
 })
 test(name+' preserves its existing plain HTTP200 MIME failure classification',async()=>{
  const p=packet(200,{'content-type':'application/octet-stream'}),io=create({requestIntervalMs:0,fetchImpl:async()=>p.response},value=>value===url)
  try{
   await assert.rejects(io.read(url),error=>/native MIME changed/.test(error.message)&&error.accessChallenge!==true&&(name==='Empower'?error.failureKind===undefined&&error.nativeHttpStatus===undefined:error.failureKind==='parser_or_contract_error'&&error.nativeHttpStatus===200))
   assert.equal(p.stats.reads,0);assert.equal(p.stats.cancels,1);assert.equal(io.stats().originalResponses[0].bodyComplete,false);assert.equal(io.isDenied(url),false)
  }finally{io.close()}
 })
}
