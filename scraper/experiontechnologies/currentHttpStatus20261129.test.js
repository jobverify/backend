import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {runNativeExperion} from './nativeRun.js'
import {HOME,CAREERS} from './nativeContract.js'
import {classifyScraperError} from '../../scraper-support/utils/failureClassification.js'
const sha=b=>createHash('sha256').update(b).digest('hex')
const {packet:denial}=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261129/current-entry-denial.json.gz',import.meta.url))))
const historical=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261125/current-declared.json.gz',import.meta.url)))).packets.find(p=>p.url===HOME)
const body=p=>Buffer.from(p.bodyBase64,'base64')
function headers(p){let h=new Headers();if(!p.rawHeadersBase64)return h;for(const line of Buffer.from(p.rawHeadersBase64,'base64').toString('latin1').split(/\r?\n/)){if(line.startsWith('HTTP/'))h=new Headers();else{const at=line.indexOf(':');if(at>0)h.append(line.slice(0,at),line.slice(at+1).trim())}}return h}
function response(p,changes={}){assert.equal(sha(body(p)),p.bodySHA256);const r=new Response(body(p),{status:changes.status??p.status,headers:changes.headers??headers(p)});Object.defineProperty(r,'url',{value:changes.url??p.finalUrl??p.url});return r}
test('the genuine current careers denial retains403 and stops before the pagination client; historical home is only an offline control',async()=>{
 assert.equal(denial.url,CAREERS);assert.equal(denial.status,403);assert.equal(denial.bodyComplete,true);assert.equal(sha(Buffer.from(denial.rawHeadersBase64,'base64')),denial.headerSHA256)
 const calls=[]
 await assert.rejects(runNativeExperion({fetchImpl:async url=>{calls.push(url);assert.ok(calls.length<=2,'no client, role or retry after the genuine denial');return response(url===HOME?historical:denial)}}),error=>{
  assert.equal(error.status,403,error.stack);assert.equal(error.httpStatus,403);assert.equal(error.abortRetries,true);assert.equal(error.requestedUrl,CAREERS);assert.equal(error.responseUrl,denial.finalUrl);assert.equal(classifyScraperError(error).failureKind,'blocked_or_access_denied');return true
 })
 assert.deepEqual(calls,[HOME,CAREERS])
})
test('original503 and retry metadata survive a changed final URL',async()=>{
 let calls=0
 await assert.rejects(runNativeExperion({fetchImpl:async()=>{calls++;return response(historical,{status:503,url:'https://other.example/upstream',headers:new Headers({'retry-after':'11'})})}}),error=>{assert.equal(error.status,503);assert.equal(error.httpStatus,503);assert.equal(error.responseUrl,'https://other.example/upstream');assert.equal(error.requestedUrl,HOME);assert.equal(error.retryDelayMs,11000);assert.notEqual(error.abortRetries,true);return true})
 assert.equal(calls,1)
})
test('an explicit successful-status access challenge cannot confer homepage authority',async()=>{
 let calls=0
 await assert.rejects(runNativeExperion({fetchImpl:async()=>{calls++;assert.equal(calls,1);return response(historical,{headers:new Headers({'cf-mitigated':'challenge'})})}}),error=>{assert.equal(error.status,200);assert.equal(error.failureKind,'blocked_or_access_denied');assert.equal(error.abortRetries,true);assert.equal(error.lifecycleCleanupAllowed,false);return true})
})
test('HTTP200 still requires the exact successful final URL',async()=>{
 let calls=0
 await assert.rejects(runNativeExperion({fetchImpl:async()=>{calls++;return response(historical,{url:'https://other.example/employer'})}}),error=>{assert.match(error.message,/URL changed/);assert.equal(error.status,undefined);return true})
 assert.equal(calls,1)
})
test('missing or malformed original status is not converted into an HTTP error',async()=>{
 for(const status of [undefined,'403',0,600,NaN]){let calls=0
  await assert.rejects(runNativeExperion({fetchImpl:async()=>{calls++;return {status,url:HOME,headers:new Headers(),text:async()=>assert.fail('invalid status cannot authorize a body read')}}}),error=>{assert.match(error.message,/original HTTP status unavailable/);assert.equal(error.status,undefined);return true});assert.equal(calls,1)
 }
})
test('caller cancellation arriving with a denial retains the exact frozen reason',async()=>{
 const caller=new AbortController(),reason=Object.freeze({caller:'Experion stop at response'});let calls=0
 await assert.rejects(runNativeExperion({signal:caller.signal,fetchImpl:async()=>{calls++;caller.abort(reason);return response(denial)}}),error=>error===reason);assert.equal(calls,1)
})
