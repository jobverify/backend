import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run,LEGACY_HOMEPAGE_URL,LEGACY_CAREERS_URL,UBS_HOMEPAGE_URL,UBS_CAREERS_URL,UBS_SEARCH_JOBS_URL} from './script.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-denial-20261129.json.gz',import.meta.url))))
const denial=fixture.packets[1],sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const urls=[LEGACY_HOMEPAGE_URL,LEGACY_CAREERS_URL,UBS_SEARCH_JOBS_URL]
const finalURLs=[UBS_HOMEPAGE_URL,UBS_CAREERS_URL,UBS_SEARCH_JOBS_URL]
// Authored minimal positive handoff controls only; no fabricated native original.
const positiveHTML=[
 '<title>Our financial services in the United States of America | UBS United States</title><a>UBS home</a><h1>UBS United States</h1><p>Credit Suisse Individuals Careers at UBS</p>',
 "<title>Careers | UBS Global</title><h1>You've got what it takes</h1><p>A career at UBS</p><a href='/global/en/careers/search-jobs.html'>Search jobs</a>",
 '<title>Search jobs | UBS Global</title><p>Looking for a change? Search our global job board. Professionals</p><a href="https://jobs.ubs.com/">Jobs</a>',
]
const statusError=(error,status,requested,final)=>error?.status===status&&error.httpStatus===status&&error.abortRetries===true&&error.requestedUrl===requested&&error.responseUrl===final&&error.sourceScopeComplete===false&&error.lifecycleCleanupAllowed===false&&error.softFailure===true

test('Credit Suisse current fixture retains complete actual301 and terminal403 originals with explicit credential-header limitation',()=>{
 assert.equal(fixture.synthetic,false);assert.equal(fixture.inventoryRecovered,false);assert.equal(fixture.terminalOriginRetried,false)
 assert.deepEqual(fixture.packets.map(p=>p.status),[301,403]);assert.equal(fixture.packets[0].url,LEGACY_HOMEPAGE_URL);assert.equal(denial.url,UBS_HOMEPAGE_URL)
 for(const packet of fixture.packets){
  const body=Buffer.from(packet.bodyBase64,'base64');assert.equal(body.length,packet.bodyBytes);assert.equal(sha(body),packet.bodySHA256);assert.equal(packet.bodyComplete,true)
  const headers=Buffer.from(packet.headerOriginalRetained?packet.rawHeadersBase64:packet.storedRedactedHeadersBase64,'base64')
  assert.equal(headers.length,packet.storedHeaderBytes);assert.equal(sha(headers),packet.storedHeaderSHA256)
  if(!packet.headerOriginalRetained){assert.equal(packet.rawHeadersBase64,null);assert.ok(packet.removedCredentialHeaderCount>0);assert.match(packet.headerRetentionLimitation,/Original credential header not retained/)}
 }
 assert.equal(denial.bodyBytes,383);assert.equal(denial.bodySHA256,'c7b410297fa6003a43dc500b3d77eaeac90939f2741e3a8debfe01b1d7c136ba')
})

for(const bodyThrows of [false,true])test('Credit Suisse exact default preserves current HTTP403'+(bodyThrows?' before a failing body reader':' before identity validation')+' and makes no alternate request',async()=>{
 const originalFetch=globalThis.fetch,calls=[];let bodyReads=0
 globalThis.fetch=async(url,init)=>{
  calls.push(url);assert.equal(url,LEGACY_HOMEPAGE_URL);assert.equal(init.redirect,'follow')
  return {status:403,ok:false,url:UBS_HOMEPAGE_URL,text:async()=>{bodyReads++;if(bodyThrows)throw Object.assign(Error('Denied body must not replace known HTTP403'),{abortRetries:true});return Buffer.from(denial.bodyBase64,'base64').toString()}}
 }
 try{await assert.rejects(run(),error=>statusError(error,403,LEGACY_HOMEPAGE_URL,UBS_HOMEPAGE_URL))}finally{globalThis.fetch=originalFetch}
 assert.deepEqual(calls,[LEGACY_HOMEPAGE_URL]);assert.equal(bodyReads,0)
})

for(const deniedStage of [0,1,2])test('Credit Suisse supplied public-page HTTP403 at stage'+deniedStage+' stops before identity validation or later handoffs',async()=>{
 const calls=[]
 await assert.rejects(run({fetchPage:async url=>{
  calls.push(url);const index=urls.indexOf(url);assert.ok(index>=0&&index<=deniedStage)
  return index===deniedStage?{status:403,url:'https://foreign.invalid/blocked',html:Buffer.from(denial.bodyBase64,'base64').toString()}:{status:200,url:finalURLs[index],html:positiveHTML[index]}
 }}),error=>statusError(error,403,urls[deniedStage],'https://foreign.invalid/blocked'))
 assert.deepEqual(calls,urls.slice(0,deniedStage+1))
})

for(const status of [401,407,429,500,503])test('Credit Suisse supplied non-success HTTP'+status+' remains terminal and cannot become an empty inventory',async()=>{
 const calls=[]
 await assert.rejects(run({fetchPage:async url=>{calls.push(url);return {status,url:UBS_HOMEPAGE_URL,html:positiveHTML[0]}}}),error=>statusError(error,status,LEGACY_HOMEPAGE_URL,UBS_HOMEPAGE_URL))
 assert.deepEqual(calls,[LEGACY_HOMEPAGE_URL])
})

for(const changedStage of [0,1,2])test('Credit Suisse HTTP200 changed final identity at stage'+changedStage+' remains rejected',async()=>{
 const calls=[]
 await assert.rejects(run({fetchPage:async url=>{
  calls.push(url);const index=urls.indexOf(url);assert.ok(index>=0&&index<=changedStage)
  return {status:200,url:index===changedStage?'https://foreign.invalid/careers':finalURLs[index],html:positiveHTML[index]}
 }}),/no longer matches the verified/)
 assert.deepEqual(calls,urls.slice(0,changedStage+1))
})
