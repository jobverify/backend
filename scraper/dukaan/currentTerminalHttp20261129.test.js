import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run,HOMEPAGE_URL,CAREERS_URL} from './script.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-employer404-20261129.json.gz',import.meta.url))))
const original=fixture.packets[0]
// Authored historical handoff control; this is not a fresh readable employer page.
const oldHandoff='<title>About Us | Dukaan</title><h5>See yourself here?</h5><p>Join the Team! Do our values resonate with you? See open positions</p><a href="https://angel.co/company/dukaan-app/jobs">Careers</a>'
const failure=async pending=>{try{await pending}catch(error){return error}assert.fail('Expected an unavailable public read to reject')}
const withFetch=async(fetchImpl,operation)=>{const previous=globalThis.fetch;globalThis.fetch=fetchImpl;try{return await operation()}finally{globalThis.fetch=previous}}

test('the current employer original is a complete genuine404 and establishes no inventory',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(original.status,404);assert.equal(original.url,HOMEPAGE_URL);assert.equal(original.bodyBytes,151557)
 const bytes=Buffer.from(original.bodyBase64,'base64');assert.equal(bytes.length,original.bodyBytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),original.bodySHA256)
 assert.equal(fixture.inventoryRecovered,false);assert.equal(fixture.verifiedEmpty,false);assert.equal(fixture.companyTotals,null);assert.equal(fixture.cleanup,false)
})

for(const status of [403,429])test('an authored historical handoff cannot recover terminal'+status+' through a browser or empty sentinel',async()=>{
 const denied=Object.assign(Error('HTTP '+status+' for '+CAREERS_URL),{status,httpStatus:status,abortRetries:true}),calls=[],browser=[]
 const error=await failure(run({fetchText:async url=>{calls.push(url);if(url===HOMEPAGE_URL)return oldHandoff;throw denied},fetchBrowserText:async url=>{browser.push(url);return "View 0 jobs Dukaan hasn't added any jobs yet"}}))
 assert.equal(error,denied);assert.deepEqual(calls,[HOMEPAGE_URL,CAREERS_URL]);assert.deepEqual(browser,[])
})

test('an unreadable network response cannot become an old empty sentinel',async()=>{
 const reason=Error('timed out reading current jobs');let browser=0
 const error=await failure(run({fetchText:async url=>{if(url===HOMEPAGE_URL)return oldHandoff;throw reason},fetchBrowserText:async()=>{browser++;throw Error('timed out')}}))
 assert.equal(error,reason);assert.equal(browser,0)
})

test('injected known refused status precedes publisher body or final URL predicates',async()=>{
 const calls=[]
 const error=await failure(run({fetchText:async url=>{calls.push(url);return{status:403,url:'https://foreign.example/blocked',html:'blocked'}}}))
 assert.equal(error.status,403);assert.equal(error.failureKind,'public_access_denied');assert.equal(error.abortRetries,true);assert.deepEqual(calls,[HOMEPAGE_URL])
})
test('injected refusal is pinned once before a failing final URL accessor',async()=>{
 let statuses=0
 const e=await failure(run({fetchText:async()=>({get status(){statuses++;return 403},get url(){throw Error('unavailable URL accessor')},html:'unread'})}))
 assert.equal(e.status,403);assert.equal(e.abortRetries,true);assert.equal(statuses,1)
})

for(const cleanup of ['resolve','reject','hang'])test('default actual404 preserves status and bounds unread response cleanup: '+cleanup,async()=>{
 let fetched=0,read=0,canceled=0;const start=performance.now()
 const error=await withFetch(async url=>{
  fetched++;assert.equal(url,HOMEPAGE_URL)
  return{status:404,ok:false,url:original.finalUrl,headers:new Headers({'content-type':'text/html'}),text:async()=>{read++;throw Error('known refused body stays unread')},body:{cancel:()=>{canceled++;if(cleanup==='reject')return Promise.reject(Error('cleanup failed'));if(cleanup==='hang')return new Promise(()=>{});return Promise.resolve()}}}
 },()=>failure(run()))
 assert.equal(error.status,404);assert.equal(error.abortRetries,true);assert.equal(fetched,1);assert.equal(read,0);assert.equal(canceled,1);assert.ok(performance.now()-start<2500)
})

test('an already canceled caller cannot start a publisher read',async()=>{
 const controller=new AbortController(),reason=Error('caller canceled');controller.abort(reason);let calls=0
 assert.equal(await failure(run({signal:controller.signal,fetchText:async()=>{calls++;return oldHandoff}})),reason);assert.equal(calls,0)
})

test('a reader cancellation owns its reason over its own failure',async()=>{
 const controller=new AbortController(),reason=Error('reader canceled')
 assert.equal(await failure(run({signal:controller.signal,fetchText:async()=>{controller.abort(reason);throw Error('reader failure')}})),reason)
})

test('an aborting reader getter cannot invoke its returned callback',async()=>{
 const controller=new AbortController(),reason=Error('getter canceled');let calls=0
 const options={signal:controller.signal,get fetchText(){controller.abort(reason);return async()=>{calls++;return oldHandoff}}}
 assert.equal(await failure(run(options)),reason);assert.equal(calls,0)
})

test('caller cancellation bounds a pending injected read',async()=>{
 const controller=new AbortController(),reason=Error('pending read canceled');let started
 const pending=run({signal:controller.signal,fetchText:()=>{started=true;return new Promise(()=>{})}})
 while(!started)await new Promise(resolve=>setImmediate(resolve))
 controller.abort(reason)
 let timer
 try{const result=await Promise.race([failure(pending),new Promise(resolve=>{timer=setTimeout(()=>resolve(Error('caller cancellation deadline missed')),100)})]);assert.equal(result,reason)}finally{clearTimeout(timer)}
})
