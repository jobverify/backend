import assert from 'node:assert/strict'
import test from 'node:test'
import {run,LEGACY_HOMEPAGE_URL,LEGACY_CAREERS_URL,UBS_HOMEPAGE_URL,UBS_CAREERS_URL,UBS_SEARCH_JOBS_URL} from './script.js'
// Authored response-boundary controls only. No synthetic current original,
// challenge HTTP response, inventory or public-read success is claimed.
const denialError=error=>error?.status===403&&error.httpStatus===403&&error.code==='CREDIT_SUISSE_PUBLIC_HTTP'&&error.abortRetries===true&&error.failureKind==='public_access_denied'&&error.lifecycleCleanupAllowed===false
for(const cleanup of ['resolve','reject','hang'])test('Credit Suisse terminal403 disposes its unread body exactly once with bounded '+cleanup+' cleanup',{timeout:5000},async()=>{
 const original=globalThis.fetch,calls=[];let cancelled=0,bodyReads=0
 globalThis.fetch=async url=>{
  calls.push(url)
  return {status:403,url:UBS_HOMEPAGE_URL,body:{cancel:()=>{cancelled++;if(cleanup==='reject')return Promise.reject(Error('Disposal must not mask terminal403'));if(cleanup==='hang')return new Promise(()=>{});return Promise.resolve()}},text:async()=>{bodyReads++;throw Error('Denied body must remain unread')}}
 }
 const started=performance.now()
 try{await assert.rejects(run(),denialError)}finally{globalThis.fetch=original}
 assert.equal(cancelled,1);assert.equal(bodyReads,0);assert.deepEqual(calls,[LEGACY_HOMEPAGE_URL]);assert.ok(performance.now()-started<3500,'Cleanup must not hang or retry native request')
})
test('Credit Suisse actual non-success status takes precedence over challenge metadata and disposes without body reads',async()=>{
 const original=globalThis.fetch;let cancelled=0,reads=0
 globalThis.fetch=async()=>({status:403,url:UBS_HOMEPAGE_URL,headers:{get:()=>{throw Error('Known status must precede challenge metadata')}},body:{cancel:async()=>{cancelled++}},text:async()=>{reads++;return 'unread'}})
 try{await assert.rejects(run(),denialError)}finally{globalThis.fetch=original}
 assert.equal(cancelled,1);assert.equal(reads,0)
})
test('Credit Suisse explicitly declared public challenge at HTTP200 remains terminal before HTML identity parsing',async()=>{
 const original=globalThis.fetch,calls=[];let cancelled=0,reads=0
 globalThis.fetch=async url=>{calls.push(url);return {status:200,url:UBS_HOMEPAGE_URL,headers:new Headers({'cf-mitigated':'challenge'}),body:{cancel:async()=>{cancelled++}},text:async()=>{reads++;return '<h1>Authored unqualified challenge boundary</h1>'}}}
 try{await assert.rejects(run(),error=>error?.code==='CREDIT_SUISSE_PUBLIC_CHALLENGE'&&error.status===200&&error.httpStatus===200&&error.failureKind==='public_access_denied'&&error.abortRetries===true&&error.sourceScopeComplete===false&&error.lifecycleCleanupAllowed===false)}finally{globalThis.fetch=original}
 assert.equal(cancelled,1);assert.equal(reads,0);assert.deepEqual(calls,[LEGACY_HOMEPAGE_URL])
})
const urls=[LEGACY_HOMEPAGE_URL,LEGACY_CAREERS_URL,UBS_SEARCH_JOBS_URL],finals=[UBS_HOMEPAGE_URL,UBS_CAREERS_URL,UBS_SEARCH_JOBS_URL]
const positiveHTML=[
 '<title>Our financial services in the United States of America | UBS United States</title><a>UBS home</a><h1>UBS United States</h1><p>Credit Suisse Individuals Careers at UBS</p>',
 "<title>Careers | UBS Global</title><h1>You've got what it takes</h1><p>A career at UBS</p><a href='/global/en/careers/search-jobs.html'>Search jobs</a>",
 '<title>Search jobs | UBS Global</title><p>Looking for a change? Search our global job board. Professionals</p><a href="https://jobs.ubs.com/">Jobs</a>',
]
for(const stage of [0,1,2])test('Credit Suisse supplied public-page explicit challenge at stage'+stage+' cannot become a valid handoff or empty inventory',async()=>{
 const calls=[]
 await assert.rejects(run({fetchPage:async url=>{
  calls.push(url);const index=urls.indexOf(url);assert.ok(index>=0&&index<=stage)
  return {status:200,url:finals[index],html:positiveHTML[index],headers:new Headers(index===stage?{'cf-mitigated':'challenge'}:{})}
 }}),error=>error?.code==='CREDIT_SUISSE_PUBLIC_CHALLENGE'&&error.status===200&&error.requestedUrl===urls[stage]&&error.abortRetries===true)
 assert.deepEqual(calls,urls.slice(0,stage+1))
})
test('Credit Suisse unknown challenge-like metadata cannot waive original HTTP200 identity predicates',async()=>{
 const original=globalThis.fetch,calls=[];let reads=0
 globalThis.fetch=async url=>{calls.push(url);return {status:200,url:UBS_HOMEPAGE_URL,headers:new Headers({'cf-mitigated':'not-challenge'}),text:async()=>{reads++;return '<h1>Authored unrelated publisher</h1>'}}}
 try{await assert.rejects(run(),/no longer matches the verified UBS handoff/)}finally{globalThis.fetch=original}
 assert.equal(reads,1);assert.deepEqual(calls,[LEGACY_HOMEPAGE_URL])
})
