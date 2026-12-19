import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {WorkdayRequestScheduler,workdayRequestScheduler} from '../myworkday/requestScheduler.js'
import {fetchWorkdayJobsApiPage} from '../myworkday/engine.js'
import {fetchWorkdayPage} from '../myworkday/pageFetch.js'
import {getScraperCatalog,createCatalogScraper} from '../providers/index.js'
import {readInventoryEvidence} from '../utils/inventoryEvidence.js'
import {RECRUITMENT_OBSERVATIONS,createVerifiedRecruitmentScraper} from '../utils/verifiedRecruitment.js'

const fixtures=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/workday-origin-stop-20261206.json.gz',import.meta.url))))
const responseAt=(url,body,status,headers={})=>Object.defineProperty(new Response(body,{status,headers}),'url',{value:url})
test.beforeEach(t=>{
 t.mock.method(globalThis,'fetch',()=>assert.fail('No live network in Workday stop regressions'))
 t.after(()=>{for(const state of workdayRequestScheduler.shards.values())clearTimeout(state.timer);workdayRequestScheduler.shards.clear();workdayRequestScheduler.stoppedOrigins?.clear()})
})

test('Workday scheduler rejects already queued and later same-origin work while preserving other tenants',async()=>{
 const scheduler=new WorkdayRequestScheduler({minIntervalMs:0,maxConcurrent:1}),first='https://one.wd5.myworkdayjobs.com/wday/cxs/one/External/jobs',later=first.replace('/External/','/Other/'),peer=first.replaceAll('one','two')
 assert.equal(typeof scheduler.recordAccessFailure,'function')
 const release=await scheduler.acquire(first),reason=Object.assign(Error('Current Workday challenge'),{status:429,accessChallenge:true,requestUrl:first,responseUrl:first,retryAfter:'30'})
 const blocked=scheduler.acquire(later).then(()=>assert.fail('Queued denied origin acquired a slot'),e=>e)
 const independent=scheduler.acquire(peer)
 scheduler.recordAccessFailure(first,reason)
 const error=await blocked
 assert.equal(error.status,429);assert.equal(error.accessChallenge,true);assert.equal(error.abortRetries,true);assert.equal(error.cause,reason);assert.equal(error.requestedUrl,later)
 await assert.rejects(scheduler.acquire(later),e=>e.status===429&&e.cause===reason)
 release();(await independent)();assert.equal(scheduler.stateFor(first).active,0)
})

for(const status of [403,429,200])test('native API stops the origin after HTTP'+status+(status===200?' challenge':''),async t=>{
 const scheduler=new WorkdayRequestScheduler({minIntervalMs:0}),api='https://stop'+status+'.wd995.myworkdayjobs.com/wday/cxs/stop/External/jobs',calls=[]
 t.mock.method(globalThis,'fetch',async url=>{calls.push(url);return responseAt(url,'Access denied',status,{'content-type':'text/html','retry-after':'0',...(status===200?{'cf-mitigated':'challenge'}:{})})})
 const read=url=>fetchWorkdayJobsApiPage({jobsApiUrl:url,appliedFacets:{},offset:0,requestScheduler:scheduler,retryBaseDelayMs:0})
 await assert.rejects(read(api),e=>e.httpStatus===status&&e.abortRetries===true)
 await assert.rejects(read(api.replace('/External/','/Another/')),e=>(e.httpStatus??e.status)===status&&e.abortRetries===true)
 assert.deepEqual(calls,[api],'No retry or other channel on the denied origin')
})

test('custom Workday page body challenge stops a later native API read on that origin',async t=>{
 const scheduler=new WorkdayRequestScheduler({minIntervalMs:0}),board='https://body.wd994.myworkdayjobs.com/External',api='https://body.wd994.myworkdayjobs.com/wday/cxs/body/External/jobs',calls=[]
 t.mock.method(globalThis,'fetch',async url=>{calls.push(url);return responseAt(url,'<title>Just a moment...</title>',200,{'content-type':'text/html'})})
 await assert.rejects(fetchWorkdayPage(board,{requestScheduler:scheduler}),e=>e.accessChallenge===true)
 await assert.rejects(fetchWorkdayJobsApiPage({jobsApiUrl:api,appliedFacets:{},offset:0,requestScheduler:scheduler,retryBaseDelayMs:0}),e=>e.accessChallenge===true&&e.abortRetries===true)
 assert.deepEqual(calls,[board])
})

test('native API HTML challenge with HTTP200 stops later channels without a header marker',async t=>{
 const scheduler=new WorkdayRequestScheduler({minIntervalMs:0}),api='https://html.wd993.myworkdayjobs.com/wday/cxs/html/External/jobs',calls=[]
 t.mock.method(globalThis,'fetch',async url=>{calls.push(url);return responseAt(url,'<title>Just a moment...</title>',200,{'content-type':'text/html'})})
 const read=url=>fetchWorkdayJobsApiPage({jobsApiUrl:url,appliedFacets:{},offset:0,requestScheduler:scheduler,retryBaseDelayMs:0})
 await assert.rejects(read(api),e=>e.accessChallenge===true&&e.httpStatus===200)
 await assert.rejects(read(api.replace('/External/','/Other/')),e=>e.accessChallenge===true)
 assert.deepEqual(calls,[api])
})

for(const fixture of fixtures.captures)test('captured '+fixture.source+' registered path stops at the first challenged Workday response',async()=>{
 const provider=getScraperCatalog().find(p=>p.source===fixture.source),pending=[...fixture.responses],calls=[]
 const fetchImpl=async(url,init={})=>{
  calls.push(String(url));const r=pending.shift();assert.ok(r,'No request after the retained challenge: '+url)
  assert.equal(String(url),r.url);assert.equal(init.method??'GET',r.method);assert.equal(init.body??null,r.requestBody??null)
  return responseAt(r.finalUrl,Buffer.from(r.rawBodyBase64,'base64'),r.status,r.headers)
 }
 let jobs,error;try{jobs=await createCatalogScraper(provider).run({fetchImpl,now:()=>fixture.capturedAt})}catch(caught){error=caught}
 assert.equal(pending.length,0);assert.deepEqual(calls,fixture.responses.map(r=>r.url))
 assert.equal(jobs?.length??0,0)
 const observed=jobs?.[RECRUITMENT_OBSERVATIONS]??error.recruitmentObservations
 assert.equal(observed.requestCount,calls.length,'An origin stop must not count a request that never reached fetch')
 if(jobs)assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 else{assert.equal(error.abortRetries,true);assert.equal(error.cause.status,429);assert.equal(error.cause.accessChallenge,true)}
})

for(const status of [403,429,200])test('raw Workday reader retains HTTP'+status+' body challenge and stops a second bound board',async()=>{
 const source='rawstop'+status,origin='https://'+source+'.wd991.myworkdayjobs.com',calls=[]
 await assert.rejects(createVerifiedRecruitmentScraper({source,companyName:'Example Company',companyCareerPage:'https://rawstop.example.test/careers/'}).run({
  fetchPage:async url=>({status:200,url,html:'<h1>Example Company Careers</h1><a href="'+origin+'/External">Jobs</a><a href="'+origin+'/Other">Other jobs</a>'}),
  fetchImpl:async url=>{calls.push(url);return responseAt(url,'<title>Just a moment...</title>',status,{'content-type':'text/html','retry-after':'0'})},
 }),error=>{assert.equal(error.recruitmentObservations.failures[0].status,status);assert.equal(error.recruitmentObservations.failures[0].accessChallenge,true);return true})
 assert.equal(calls.length,1)
})
