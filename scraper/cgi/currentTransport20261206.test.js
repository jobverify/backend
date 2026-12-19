import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run,buildSearchUrl} from './script.js'
import {classifyScraperError} from '../../scraper-support/utils/failureClassification.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-outage-20261206.json.gz',import.meta.url))))
const captured=fixture.responses[0]

test('current CGI challenge redirect is retained and never followed',async t=>{
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url,options)=>{calls.push({url,options});return new Response(captured.body,{status:captured.status,headers:captured.headers})})
 await assert.rejects(run(),error=>{
  assert.equal(error.status,302);assert.equal(error.accessChallenge,true);assert.equal(error.abortRetries,true)
  assert.equal(classifyScraperError(error).failureKind,'blocked_or_access_denied');return true
 })
 assert.equal(calls.length,1);assert.equal(calls[0].url,buildSearchUrl());assert.equal(calls[0].options.redirect,'manual')
 assert.ok(calls[0].options.signal)
})
for(const status of [403,429])test('CGI preserves HTTP'+status+' and stops the native inventory read',async t=>{
 const calls=[]
 t.mock.method(globalThis,'fetch',async url=>{calls.push(url);return new Response('unavailable',{status})})
 await assert.rejects(run(),error=>error.status===status&&error.abortRetries===true)
 assert.deepEqual(calls,[buildSearchUrl()])
})
// Counterexample markup exercises the existing table parser and a later denied
// detail; this is not represented as a captured current public inventory.
const syntheticListing=[1,2].map(id=>'<tr><td><a href="?Page=JobDetails&Jobid='+id+'">TEST'+id+'</a></td><td>Test Engineer '+id+'</td><td>Engineering</td><td>Bengaluru</td><td>India</td></tr>').join('')
for(const status of [403,429])test('a CGI detail HTTP'+status+' prevents later detail reads',async t=>{
 const calls=[]
 t.mock.method(globalThis,'fetch',async url=>{calls.push(url);return url===buildSearchUrl()?new Response(syntheticListing,{headers:{'content-type':'text/html'}}):new Response('unavailable',{status})})
 await assert.rejects(run(),error=>error.status===status&&error.abortRetries===true)
 assert.equal(calls.length,2);assert.equal(new URL(calls.at(-1)).searchParams.get('Jobid'),'1')
})
test('a CGI challenge body with HTTP200 cannot become a verified empty inventory',async t=>{
 t.mock.method(globalThis,'fetch',async()=>new Response('<html><title>Radware Captcha Page</title><body>Verify you are human</body></html>',{headers:{'content-type':'text/html'}}))
 await assert.rejects(run(),error=>error.status===200&&error.accessChallenge===true&&error.abortRetries===true)
})
