import assert from 'node:assert/strict'
import test from 'node:test'
import * as kpmg from '../../scraper/kpmg/script.js'
import {run as zensar} from '../../scraper/zensar/script.js'
import {run as volkswagen,BOARD_URL} from '../../scraper/volkswagengrouptechnologysolutionsindia/script.js'
import * as renewbuy from '../../scraper/renewbuy/script.js'
import * as jungleworks from '../../scraper/jungleworks/script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../utils/inventoryEvidence.js'

// Explicit fault-control models only. None of these strings is a publisher capture.
const corporate=`<a href="${kpmg.INDIA_PRACTICE_URL}">Search and Apply - KI</a><a href="https://ejgk.fa.em2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_3">Search and Apply - KGS</a><a href="https://ejgk.fa.em2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_3001">Search and Apply - KDN India</a>`
const vwBoard='<title>Career Opportunities</title><h1 id="candidateProfileTitle">Career Opportunities</h1><input id="career_ns" value="job_listing_summary"><input id="company" value="volkswag04"><div id="careerJobSearchContainer"></div><script>window.addEventListener("load", getInitialJobSearchData); careerJobSearchController.getInitialJobSearchData(); var marker="ajaxSecKey=control"; var ajaxSecKey="control";</script>'
const response=(url,body,status=200,headers={})=>Object.defineProperty(new Response(body,{status,headers}), 'url',{value:url})
const stop=()=>Object.assign(Error('A challenged body must remain unread'),{abortRetries:true})
const denied=(error,status)=>error?.accessChallenge===true&&error.status===status&&error.httpStatus===status&&error.softFailure===true&&error.abortRetries===true&&error.failureKind==='blocked_or_access_denied'&&error.lifecycleCleanupAllowed===false&&error.sourceScopeComplete===false
const turn=()=>new Promise(resolve=>setImmediate(resolve))
const scenarios=[
 ['KPMG corporate',async(t,fetchImpl,signal)=>kpmg.run({fetchImpl,signal}),0],
 ['KPMG native API',async(t,fetchImpl,signal)=>kpmg.run({signal,fetchImpl:(url,init)=>url===kpmg.CAREERS_URL?response(url,corporate):url===kpmg.INDIA_PRACTICE_URL?response(url,'Forbidden',403):fetchImpl(url,init)}),0],
 ['Zensar default JSON',async(t,fetchImpl,signal)=>{t.mock.method(globalThis,'fetch',fetchImpl);return zensar({signal})},0],
 ['Volkswagen active bootstrap',async(t,fetchImpl,signal)=>{let calls=0;t.mock.method(globalThis,'fetch',(url,init)=>calls++===0?response(url,vwBoard):fetchImpl(url,init));return volkswagen({signal})},0],
 ['Volkswagen active DWR',async(t,fetchImpl,signal)=>{let calls=0;t.mock.method(globalThis,'fetch',(url,init)=>calls++<2?response(url,vwBoard):fetchImpl(url,init));return volkswagen({signal})},0],
 ['RenewBuy corporate',async(t,fetchImpl,signal)=>renewbuy.run({fetchImpl,signal,nativeRecovery:false}),0],
 ['Jungleworks corporate',async(t,fetchImpl,signal)=>jungleworks.run({fetchImpl,signal}),0],
]
for(const[name,run]of scenarios)for(const status of[200,503])for(const header of['cf-mitigated','x-amzn-waf-action'])test(name+' HTTP'+status+' '+header+' retains typed denial and cancels one unread entity',async t=>{
 let calls=0,bodyReads=0,cancels=0
 await assert.rejects(run(t,async url=>{
  calls++;return{url,status,ok:status===200,headers:new Headers({[header]:' CHALLENGE ','retry-after':'8'}),json(){bodyReads++;throw stop()},text(){bodyReads++;throw stop()},body:{cancel(){cancels++}}}
 }),error=>denied(error,status)&&(status!==503||error.retryDelayMs===8000))
 await turn();assert.equal(calls,1);assert.equal(bodyReads,0);assert.equal(cancels,1)
})

for(const[name,run]of scenarios.filter(([name])=>!name.includes('native API')&&!name.includes('active DWR')))test(name+' pre-aborted opaque caller invokes no transport',async t=>{
 const controller=new AbortController();controller.abort(null);let calls=0
 await assert.rejects(run(t,async()=>{calls++;throw Error('pre-aborted transport must not run')},controller.signal),error=>error===null)
 assert.equal(calls,0)
})

test('RenewBuy ordinary expected corporate403 remains a two-page diagnostic with unknown inventory and cleanup forbidden',async()=>{
 const calls=[],jobs=await renewbuy.run({nativeRecovery:false,fetchImpl:async url=>{calls.push(url);return response(url,'Forbidden',403,{'cf-mitigated':'not-challenge'})}})
 assert.deepEqual(calls,[renewbuy.HOMEPAGE_URL,renewbuy.CAREERS_URL]);assert.equal(jobs.length,0)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(readInventoryEvidence(jobs).reportedTotal,null)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
for(const header of['cf-mitigated','x-amzn-waf-action'])test('RenewBuy already held corporate403 '+header+' retains its declared diagnostic behavior',async()=>{
 const calls=[],jobs=await renewbuy.run({nativeRecovery:false,fetchImpl:async url=>{calls.push(url);return response(url,'Forbidden',403,{[header]:'challenge'})}})
 assert.equal(jobs.length,0);assert.equal(calls.length,2);assert.equal(readInventoryEvidence(jobs).reportedTotal,null)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

test('Zensar ordinary default HTTP200 parses a controlled empty native Oracle pair without a header false positive',async t=>{
 let parsed=0
 t.mock.method(globalThis,'fetch',async url=>({url,status:200,ok:true,headers:new Headers({'cf-mitigated':'not-challenge','x-amzn-waf-action':'allow'}),json:async()=>{parsed++;return{items:[{SiteNumber:'CX_1',Limit:24,Offset:0,TotalJobsCount:0,requisitionList:[]}]}}}))
 const jobs=await zensar();assert.equal(jobs.length,0);assert.ok(parsed>=1);assert.equal(readInventoryEvidence(jobs).reportedTotal,0)
})

test('Jungleworks ordinary403 keeps the existing incomplete-listing code and unknown totals',async()=>{
 let cancelled=0
 await assert.rejects(jungleworks.run({fetchImpl:async url=>({url,status:403,headers:new Headers(),body:{cancel(){cancelled++}},text(){throw Error('unread')}})}),error=>error.accessChallenge!==true&&error.status===403&&error.code==='access_denied'&&error.failureKind==='incomplete_listing'&&error.inventoryEvidence.reportedTotal===null)
 await turn();assert.equal(cancelled,1)
})

for(const name of['KPMG corporate','RenewBuy corporate','Jungleworks corporate'])test(name+' foreign response identity cannot become a native200 challenge',async t=>{
 const run=scenarios.find(row=>row[0]===name)[1];let cancelled=0
 await assert.rejects(run(t,async _url=>({url:new URL('/foreign','https://unrelated.example').href,status:200,ok:true,headers:new Headers({'cf-mitigated':'challenge'}),body:{cancel(){cancelled++}},text:async()=>'<h1>Unrelated</h1>'})),error=>error.accessChallenge!==true)
 await turn();assert.equal(cancelled,1)
})

test('RenewBuy an ordinary newly available corporate200 remains a fatal contract change and cancels its unread entity',async()=>{
 let cancelled=0,calls=0
 await assert.rejects(renewbuy.run({fetchImpl:async url=>{calls++;return{url,status:200,headers:new Headers(),body:{cancel(){cancelled++}},text(){throw Error('must not read changed corporate body')}}}}),error=>error.accessChallenge!==true&&/official surface changed/.test(error.message))
 assert.equal(calls,1);assert.equal(cancelled,1)
})

test('RenewBuy native listing200 challenge survives the source coverage wrapper after ordinary corporate403 and a held native profile403',async()=>{
 let cancelled=0,bodyReads=0
 await assert.rejects(renewbuy.run({fetchImpl:async url=>{
  if(url===renewbuy.HOMEPAGE_URL||url===renewbuy.CAREERS_URL)return response(url,'Forbidden',403)
  if(url===renewbuy.PROFILE_URL)return response(url,'Forbidden',403)
  assert.equal(url,renewbuy.JOBS_URL);return{url,status:200,headers:new Headers({'cf-mitigated':'challenge'}),body:{cancel(){cancelled++}},text(){bodyReads++;throw stop()}}
 }}),error=>denied(error,200)&&error.requestUrl===renewbuy.JOBS_URL)
 assert.equal(bodyReads,0);assert.equal(cancelled,1)
})
