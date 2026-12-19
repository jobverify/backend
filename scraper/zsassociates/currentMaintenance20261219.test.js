import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createZSAssociatesScraper,run} from './script.js'
import {currentZSReader} from './currentRead20261219.js'
const original=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/maintenance-20261219.json.gz',import.meta.url))))
const response=(body=Buffer.from(original.bodyBase64,'base64'),status=200,headers=original.headers,url=original.finalUrl)=>Object.defineProperty(new Response(body,{status,headers}),'url',{value:url})

test('ZS classifies the genuine HTTP200 maintenance document as an upstream outage after one public read',async()=>{
 const actual=globalThis.fetch;let reads=0
 const fetchImpl=async()=>{reads++;if(reads>1)throw Object.assign(Error('Unexpected maintenance retry'),{abortRetries:true});return response()}
 globalThis.fetch=(...args)=>fetchImpl(...args)
 try{await assert.rejects(run({fetchImpl,requestIntervalMs:0}),error=>error.softFailure===true&&error.failureKind==='network_or_timeout'&&error.httpStatus===200&&error.upstreamOutage===true&&error.abortRetries===true&&error.lifecycleCleanupAllowed===false&&error.sourceScopeComplete===false);assert.equal(reads,1)}finally{globalThis.fetch=actual}
})

test('ZS preserves the caller-injected legacy JSON adapter',async()=>{
 let reads=0;const jobs=await createZSAssociatesScraper().run({fetchJson:async()=>{reads++;return{jobs:[],totalCount:0}}})
 assert.equal(reads,1);assert.deepEqual(jobs,[])
})

for(const [label,body,headers] of [
 ['similar maintenance wording','<title>Application Maintenance | ZS</title><p>Different publisher document.</p>',{'content-type':'text/html'}],
 ['changed original document',Buffer.concat([Buffer.from(original.bodyBase64,'base64'),Buffer.from(' ')]),original.headers],
 ['HTML labelled as JSON','<html>Unreviewed response</html>',{'content-type':'application/json'}],
 ['missing JSON MIME','{"jobs":[],"totalCount":0}',{}],
])test('ZS does not promote '+label+' to the reviewed maintenance classification',async()=>{
 let reads=0;await assert.rejects(run({requestIntervalMs:0,fetchImpl:async()=>{reads++;return response(body,200,headers)}}),error=>error.sourceAvailability!=='publisher-maintenance')
 assert.equal(reads,1)
})

for(const status of [401,403,429])for(const cancelCaller of [false,true])test('ZS stops original HTTP '+status+' before its body'+(cancelCaller?' and preserves caller identity':''),async()=>{
 const caller=new AbortController(),reason=Object.freeze({opaque:'caller during denied disposal'})
 let calls=0,reads=0,cancels=0
 const value=response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('denied'))},cancel(){cancels++;if(cancelCaller)caller.abort(reason)}}),status,{'content-type':'text/html'})
 value.body.getReader=()=>{reads++;throw Error('Denied body must not be read')}
 await assert.rejects(run({signal:caller.signal,requestIntervalMs:0,fetchImpl:async()=>{calls++;return value}}),error=>cancelCaller?error===reason:error.httpStatus===status&&error.failureKind==='blocked_or_access_denied')
 assert.equal(calls,1);assert.equal(reads,0);assert.equal(cancels,1)
})

test('ZS refuses a changed original response URL even with exact maintenance bytes',async()=>{
 await assert.rejects(run({requestIntervalMs:0,fetchImpl:async()=>response(undefined,200,original.headers,'https://foreign.invalid/api/jobs')}),error=>error.failureKind==='parser_or_contract_error'&&error.sourceAvailability!=='publisher-maintenance')
})

test('ZS rejects the original caller abort before any request',async()=>{
 const caller=new AbortController(),reason=Object.freeze({opaque:'already stopped'});caller.abort(reason);let reads=0
 await assert.rejects(run({signal:caller.signal,fetchImpl:async()=>{reads++;return response()}}),error=>error===reason);assert.equal(reads,0)
})

test('ZS expires a synchronous late successful response before reading its body',async()=>{
 let reads=0,cancels=0
 const value=response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('{"jobs":[],"totalCount":0}'))},cancel(){cancels++}}),200,{'content-type':'application/json'})
 const getReader=value.body.getReader.bind(value.body);value.body.getReader=()=>{reads++;return getReader()}
 await assert.rejects(run({sourceTimeoutMs:100,requestIntervalMs:0,fetchImpl:async()=>{const until=performance.now()+180;while(performance.now()<until){/* Deliberately block timer delivery. */}return value}}),error=>error?.name==='TimeoutError')
 assert.equal(reads,0);assert.equal(cancels,1)
})

test('ZS keeps a physical denial authoritative when its local deadline expires during cleanup',async()=>{
 const value=response(new ReadableStream({cancel(){const until=performance.now()+180;while(performance.now()<until){/* Deliberately delay denial cleanup. */}}}),403,{'content-type':'text/html'})
 await assert.rejects(run({sourceTimeoutMs:100,requestIntervalMs:0,fetchImpl:async()=>value}),error=>error.httpStatus===403&&error.failureKind==='blocked_or_access_denied')
})

test('ZS stops a synchronous body-read overrun within the original source deadline',async()=>{
 let reads=0,cancels=0
 const value=response('{"jobs":[],"totalCount":0}',200,{'content-type':'application/json'}),get=value.body.getReader.bind(value.body)
 value.body.getReader=()=>{const reader=get();return{
  read(){reads++;const until=performance.now()+180;while(performance.now()<until){/* Deliberately block during a body read. */}return reader.read()},
  cancel(reason){cancels++;return reader.cancel(reason)},releaseLock(){reader.releaseLock()},
 }}
 await assert.rejects(run({sourceTimeoutMs:100,requestIntervalMs:0,fetchImpl:async()=>value}),error=>error?.name==='TimeoutError')
 assert.equal(reads,1);assert.equal(cancels,1)
})

test('ZS preserves synthetic positive JSON mapping and observes the public read policy',async()=>{
 let reads=0
 const payload={jobs:[{data:{id:'synthetic-control-only',title:'Test engineer',city:'Pune',country:'India',description:'Synthetic compatibility criteria for a local test; this is not an acquired vacancy.',employment_type:'FULL_TIME'}}],totalCount:1}
 const jobs=await createZSAssociatesScraper({now:()=> '2026-12-19T00:00:00.000Z'}).run({requestIntervalMs:0,fetchImpl:async(url,init)=>{
  reads++;assert.equal(url,original.url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.headers.Accept,'application/json');return response(JSON.stringify(payload),200,{'content-type':'application/json; charset=utf-8'})
 }})
 assert.equal(reads,1);assert.equal(jobs.length,1);assert.equal(jobs[0].jobId,'synthetic-control-only');assert.equal(jobs[0].country,'India')
})

for(const url of ['https://foreign.invalid/api/jobs?country=India','https://jobs.zs.com/private?country=India','https://jobs.zs.com/api/jobs?country=India#other'])test('ZS rejects an unbound public request '+url,async()=>{
 let reads=0;const reader=currentZSReader({requestIntervalMs:0,fetchImpl:async()=>{reads++;return response()}})
 try{await assert.rejects(reader.read(url),/Unbound/);assert.equal(reads,0)}finally{reader.close()}
})
