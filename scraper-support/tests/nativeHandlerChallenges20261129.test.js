import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {withAnnapurnaPublicRead} from '../../scraper/annapurnafinance/publicRead.js'
import {withCurrentBataRead} from '../../scraper/bataindia/publicRead.js'
import {createCurrentAryaAiScraper,HOME,CAREERS} from '../../scraper/aryaai/currentNative.js'
import {createNativeDripCapitalScraper} from '../../scraper/dripcapital/nativeCareers20261114.js'
import {replayNative} from '../../scraper/dripcapital/fixtures/nativeReplay20261114.js'
import {createGreendotNativeBoundary} from '../../scraper/greendot/nativeBoundary.js'
import {sourceLifecycleCleanupForbidden} from '../utils/inventoryEvidence.js'

const annapurna='https://annapurnafinance.in/career-openings/',bata='https://bata.sensehq.com/careers'
const sources=[
 ['annapurna',options=>withAnnapurnaPublicRead({minRequestIntervalMs:0,...options},io=>io.read(annapurna,{mime:'html'}))],
 ['bata',options=>withCurrentBataRead({minRequestIntervalMs:0,...options},io=>io.read(bata,'opening'))],
 ['arya',options=>createCurrentAryaAiScraper().run(options)],
 ['drip',options=>createNativeDripCapitalScraper().run(options)],
]
const denied=error=>error?.accessChallenge===true&&error.failureKind==='blocked_or_access_denied'&&error.softFailure===true&&error.abortRetries===true&&error.lifecycleCleanupAllowed===false&&error.sourceScopeComplete===false
for(const[label,run]of sources)for(const status of[200,503])for(const header of['cf-mitigated','x-amzn-waf-action'])test(label+' explicit HTTP'+status+' '+header+' keeps typed denial before any body parsing',async()=>{
 let calls=0,opens=0,cancels=0
 await assert.rejects(run({fetchImpl:async url=>{
  calls++;return{status,url,redirected:false,headers:new Headers({'content-type':'application/octet-stream',[header]:' CHALLENGE ','retry-after':'8'}),arrayBuffer(){throw Error('unread')},body:{getReader(){opens++;throw Error('Challenge body must remain unread')},cancel(){cancels++}}}
 }}),error=>denied(error)&&error.status===status&&error.httpStatus===status&&(status!==503||error.retryDelayMs===8000))
 assert.equal(calls,1);assert.equal(opens,0);assert.equal(cancels,1)
})
for(const header of['cf-mitigated','x-amzn-waf-action'])test('Annapurna explicitly allowed302 cannot authorize a challenge redirect',async()=>{
 let cancelled=0
 await assert.rejects(withAnnapurnaPublicRead({minRequestIntervalMs:0,fetchImpl:async url=>({url,status:302,headers:new Headers({location:'https://hr1.to/declared',[header]:'challenge'}),body:{cancel(){cancelled++}}})},io=>io.read(annapurna,{redirect:true})),error=>denied(error)&&error.status===302)
 assert.equal(cancelled,1)
})
test('ordinary Annapurna302 retains the declared manual handoff',async()=>{
 const result=await withAnnapurnaPublicRead({minRequestIntervalMs:0,fetchImpl:async url=>({url,status:302,headers:new Headers({location:'https://hr1.to/declared','cf-mitigated':'not-challenge'})})},io=>io.read(annapurna,{redirect:true}))
 assert.deepEqual(result,{location:'https://hr1.to/declared'})
})
test('ordinary Bata200 keeps the original body and receipt hash',async()=>{
 let receipt
 const result=await withCurrentBataRead({minRequestIntervalMs:0,fetchImpl:async url=>({url,status:200,headers:new Headers(),'html':'<h1>Native Careers</h1>'})},async io=>{const text=await io.read(bata,'opening');receipt=io.receipts[0];return text})
 assert.equal(result,'<h1>Native Careers</h1>');assert.equal(receipt.bytes,23);assert.match(receipt.sha256,/^[a-f0-9]{64}$/)
})
for(const header of['cf-mitigated','x-amzn-waf-action'])test('Drip genuine first carrier cannot authorize a challenge301 at the second declared carrier',async()=>{
 const original=replayNative();let calls=0,cancels=0
 await assert.rejects(createNativeDripCapitalScraper().run({fetchImpl:async(url,init)=>{
  if(calls++===0)return original.fetchImpl(url,init)
  return{url,status:301,redirected:false,arrayBuffer(){throw Error('unread')},headers:new Headers({[header]:'challenge'}),body:{getReader(){throw Error('unread')},cancel(){cancels++}}}
 }}),error=>denied(error)&&error.status===301)
 assert.equal(calls,2);assert.equal(cancels,1)
})
test('Drip genuine retained full native pairs keep four India text records with existing completeness holds',async()=>{
 const original=replayNative(),jobs=await createNativeDripCapitalScraper().run({fetchImpl:original.fetchImpl})
 assert.equal(jobs.length,4);assert.equal(original.reads.length,14);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.ok(jobs.every(row=>row.country==='India'&&row.sourceRenderedCriteriaComplete===false&&row.sourceApplicationQualificationComplete===false))
})
for(const header of['cf-mitigated','x-amzn-waf-action'])test('Arya retained public briefs keep an explicit200 role challenge as a held detail observation',async()=>{
 const fixture=label=>gunzipSync(readFileSync(new URL('../../scraper/aryaai/test-data/current-20261103/'+label+'.html.gz',import.meta.url))).toString('utf8')
 let bodyReads=0,cancels=0
 const jobs=await createCurrentAryaAiScraper().run({fetchPage:async url=>{
  if(url===HOME||url===CAREERS)return{url,status:200,html:fixture(url===HOME?'home':'careers')}
  return{url,status:200,headers:new Headers({[header]:'challenge'}),get html(){bodyReads++;throw Error('unread')},body:{cancel(){cancels++}}}
 }})
 assert.equal(jobs.length,0);assert.equal(bodyReads,0);assert.equal(cancels,1)
 assert.equal(jobs.sourceAudit.observations[0].nativeDetail.status,200)
 assert.equal(jobs.sourceAudit.observations[0].nativeDetail.kind,'access-denied')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
const greendot=(fetchImpl,events=[])=>createGreendotNativeBoundary({fetchImpl,now:()=>new Date().toISOString(),requestScheduler:{acquire:async()=>()=>events.push('released')}})
for(const header of['cf-mitigated','x-amzn-waf-action'])test('Green Dot explicit200 '+header+' stops peers at headers and retains the settled original error body',async()=>{
 const events=[],url='https://greendotcorp.wd1.myworkdayjobs.com/en-us/gdc',raw='Original challenge entity'
 const read=greendot(async()=>({url,status:200,headers:new Headers({'content-type':'text/html',[header]:'challenge'}),body:new ReadableStream({start(c){c.enqueue(new TextEncoder().encode(raw));c.close()}})}),events)
 await assert.rejects(read(url,{html:true,onStop:error=>{assert.equal(denied(error),true);events.push('stopped')}}),error=>denied(error)&&error.nativeCapture.rawText===raw&&error.nativeCapture.status===200)
 assert.deepEqual(events,['stopped','released'])
})
test('Green Dot typed200 challenge survives body acquisition failure and releases scheduler ownership',async()=>{
 const events=[],url='https://greendotcorp.wd1.myworkdayjobs.com/en-us/gdc',bodyError=Error('controlled body acquisition')
 const read=greendot(async()=>({url,status:200,headers:new Headers({'cf-mitigated':'challenge'}),body:{getReader(){events.push('getReader');throw bodyError}}}),events)
 await assert.rejects(read(url,{onStop:()=>events.push('stopped')}),error=>denied(error)&&error.cause===bodyError)
 assert.deepEqual(events,['stopped','getReader','released'])
})
test('Green Dot foreign200 final URL keeps its original identity failure despite challenge headers',async()=>{
 const url='https://greendotcorp.wd1.myworkdayjobs.com/en-us/gdc'
 const read=greendot(async()=>({url:url+'/foreign',status:200,headers:new Headers({'cf-mitigated':'challenge'}),body:new ReadableStream({start(c){c.close()}})}))
 await assert.rejects(read(url),error=>error.accessChallenge!==true&&/exact response URL mismatch/.test(error.message))
})
