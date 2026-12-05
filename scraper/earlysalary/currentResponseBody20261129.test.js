import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run,HOMEPAGE_URL,REDIRECTED_HOMEPAGE_URL,CAREERS_URL,JOBS_URL} from './script.js'
const {packet}=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-entry-20261129.json.gz',import.meta.url)))),sha=b=>createHash('sha256').update(b).digest('hex');assert.equal(packet.status,502);assert.equal(sha(Buffer.from(packet.bodyBase64,'base64')),packet.bodySHA256)
const readerFailure=Object.freeze({control:'body reader failure'}),cleanupFailure=Object.freeze({control:'cleanup failure'})
async function withFetch(serve,fn){const previous=globalThis.fetch;globalThis.fetch=serve;try{return await fn()}finally{globalThis.fetch=previous}}
function failingResponse({status=packet.status,url=packet.finalUrl,headers=new Headers(),cancel=()=>{},text=()=>{throw readerFailure}}={}){return{status,url,headers,body:{cancel},text}}
const controls={
 [HOMEPAGE_URL]:{status:200,url:REDIRECTED_HOMEPAGE_URL,html:`<title>India's largest lending platform | Fibe</title><a href="/careers/">Careers</a><p>Explore jobs at Fibe</p>`},
 [CAREERS_URL]:{status:200,url:CAREERS_URL,html:'<title>Career - Join our Team | Fibe</title><link rel="canonical" href="https://www.fibe.in/careers/"><h1>Be a Part of Fibe</h1><p>No Jobs found</p><h2>Rewards and recognition keep us going</h2><script>{"currentjobopeningsdepts":null}</script>'},
 [JOBS_URL]:{status:404,url:'https://www.fibe.in/jobs/',html:'<html><title>Fibe</title><body>404</body></html>'},
}
test('genuine current502 metadata wins over an injected rejecting body reader and disposes without reading',async()=>{
 let reads=0,cancels=0,calls=0
 await withFetch(async url=>{calls++;assert.equal(url,HOMEPAGE_URL);return failingResponse({text:async()=>{reads++;throw readerFailure},cancel:()=>{cancels++}})},async()=>assert.rejects(run(),error=>error.status===502&&error.httpStatus===502&&error.requestedUrl===HOMEPAGE_URL&&error.responseUrl===packet.finalUrl));assert.equal(reads,0);assert.equal(cancels,1);assert.equal(calls,1)
})
test('a rejecting disposal cannot erase the known HTTP error or retry metadata',async()=>{
 let reads=0,cancels=0
 await withFetch(async()=>failingResponse({status:503,headers:new Headers({'retry-after':'9'}),text:()=>{reads++;throw readerFailure},cancel:async()=>{cancels++;throw cleanupFailure}}),async()=>assert.rejects(run(),error=>error.status===503&&error.retryDelayMs===9000));assert.equal(reads,0);assert.equal(cancels,1)
})
test('a hanging disposal has a finite shared cleanup deadline and retains the original502',async()=>{
 let timer,cancels=0
 try{await withFetch(async()=>failingResponse({cancel:()=>{cancels++;return new Promise(()=>{})}}),async()=>{const result=await Promise.race([run().then(()=>({resolved:true}),error=>({error})),new Promise(resolve=>{timer=setTimeout(()=>resolve({pending:true}),3000)})]);assert.equal(result.pending,undefined);assert.equal(result.error?.status,502)});assert.equal(cancels,1)}finally{clearTimeout(timer)}
})
test('an explicit successful-status challenge is typed before body access',async()=>{
 let reads=0,cancels=0
 await withFetch(async()=>failingResponse({status:200,headers:new Headers({'cf-mitigated':'challenge'}),text:()=>{reads++;throw readerFailure},cancel:()=>{cancels++}}),async()=>assert.rejects(run(),error=>error.status===200&&error.accessChallenge===true&&error.abortRetries===true));assert.equal(reads,0);assert.equal(cancels,1)
})
test('a cleanup body getter failure cannot replace the already observed status',async()=>{
 const response=failingResponse();Object.defineProperty(response,'body',{get(){throw cleanupFailure}})
 await withFetch(async()=>response,async()=>assert.rejects(run(),error=>error.status===502&&error!==cleanupFailure))
})
test('a successful response still propagates its exact body-reader failure',async()=>{
 let reads=0,cancels=0
 await withFetch(async()=>failingResponse({status:200,url:REDIRECTED_HOMEPAGE_URL,text:()=>{reads++;throw readerFailure},cancel:()=>{cancels++}}),async()=>assert.rejects(run(),error=>error===readerFailure));assert.equal(reads,1);assert.equal(cancels,0)
})
test('the intentionally allowed jobs404 still consumes its control body and unchanged empty-page checks',async()=>{
 const calls=[],reads=[],cancels=[]
 await withFetch(async url=>{calls.push(url);const p=controls[url];assert.ok(p);return failingResponse({...p,text:()=>{reads.push(url);return p.html},cancel:()=>{cancels.push(url)}})},async()=>assert.deepEqual(await run(),[]));assert.deepEqual(calls,[HOMEPAGE_URL,CAREERS_URL,JOBS_URL]);assert.deepEqual(reads,calls);assert.equal(cancels.length,0)
})
test('body failure at the allowed jobs404 is not replaced by a fabricated verified-missing result',async()=>{
 const calls=[]
 await withFetch(async url=>{calls.push(url);const p=controls[url];return failingResponse({...p,text:()=>{if(url===JOBS_URL)throw readerFailure;return p.html}})},async()=>assert.rejects(run(),error=>error===readerFailure));assert.deepEqual(calls,[HOMEPAGE_URL,CAREERS_URL,JOBS_URL])
})
test('invalid original status is rejected before body access without inventing HTTP facts',async()=>{
 let reads=0
 await withFetch(async()=>failingResponse({status:'502',text:()=>{reads++;throw readerFailure}}),async()=>assert.rejects(run(),error=>/original HTTP status unavailable/.test(error.message)&&error.status===undefined));assert.equal(reads,0)
})
test('an already aborted caller retains its frozen reason without a fetch',async()=>{
 const caller=new AbortController(),reason=Object.freeze({caller:'Early no reads'});caller.abort(reason);let calls=0
 await withFetch(async()=>{calls++;return failingResponse()},async()=>assert.rejects(run({signal:caller.signal}),error=>error===reason));assert.equal(calls,0)
})
test('a caller cancellation during disposal wins over known HTTP status and cleanup failure',async()=>{
 const caller=new AbortController(),reason=Object.freeze({caller:'Early cleanup stop'});let cancels=0
 await withFetch(async()=>failingResponse({cancel:()=>{cancels++;caller.abort(reason);throw cleanupFailure}}),async()=>assert.rejects(run({signal:caller.signal}),error=>error===reason));assert.equal(cancels,1)
})
