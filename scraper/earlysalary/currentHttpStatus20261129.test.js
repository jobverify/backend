import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run, HOMEPAGE_URL, REDIRECTED_HOMEPAGE_URL, CAREERS_URL, JOBS_URL} from './script.js'
import {classifyScraperError} from '../../scraper-support/utils/failureClassification.js'

const sha=b=>createHash('sha256').update(b).digest('hex')
const {packet}=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-entry-20261129.json.gz',import.meta.url))))
function headers(){let h=new Headers();for(const line of Buffer.from(packet.rawHeadersBase64,'base64').toString('latin1').split(/\r?\n/)){if(line.startsWith('HTTP/'))h=new Headers();else{const at=line.indexOf(':');if(at>0)h.append(line.slice(0,at),line.slice(at+1).trim())}}return h}
function response(changes={}){const b=Buffer.from(packet.bodyBase64,'base64');assert.equal(sha(b),packet.bodySHA256);const r=new Response(b,{status:changes.status??packet.status,headers:changes.headers??headers()});Object.defineProperty(r,'url',{value:changes.url??packet.finalUrl});return r}
async function withFetch(serve,fn){const previous=globalThis.fetch;globalThis.fetch=serve;try{return await fn()}finally{globalThis.fetch=previous}}
// These small legacy contract documents are controls, not current public responses.
const legacyHome={status:200,url:REDIRECTED_HOMEPAGE_URL,html:`<title>India's largest lending platform | Fibe</title><a href="/careers/">Careers</a><p>Explore jobs at Fibe</p>`}
const legacyCareers={status:200,url:CAREERS_URL,html:'<title>Career - Join our Team | Fibe</title><link rel="canonical" href="https://www.fibe.in/careers/"><h1>Be a Part of Fibe</h1><p>No Jobs found</p><h2>Rewards and recognition keep us going</h2><script>{"currentjobopeningsdepts":null}</script>'}

test('genuine current legacy homepage502 retains original metadata and stops before careers',async()=>{
 assert.equal(packet.url,HOMEPAGE_URL);assert.equal(packet.status,502);assert.equal(packet.bodyComplete,true);assert.equal(packet.bodyOriginalRetained,true);assert.equal(packet.bodyBytes,507);assert.match(Buffer.from(packet.bodyBase64,'base64').toString('utf8'),/Failed to contact the origin/)
 let calls=0
 await withFetch(async url=>{calls++;assert.equal(calls,1,'no downstream or retry after this current failure');assert.equal(url,HOMEPAGE_URL);return response()},async()=>assert.rejects(run(),error=>{assert.equal(error.status,502,error.stack);assert.equal(error.httpStatus,502);assert.equal(error.requestedUrl,HOMEPAGE_URL);assert.equal(error.responseUrl,packet.finalUrl);assert.equal(classifyScraperError(error).failureKind,'network_or_timeout');assert.notEqual(error.abortRetries,true);return true}))
 assert.equal(calls,1)
})
test('503 retry metadata survives a changed final URL before successful publisher checks',async()=>{
 await withFetch(async()=>response({status:503,url:'https://other.example/unavailable',headers:new Headers({'retry-after':'13'})}),async()=>assert.rejects(run(),error=>{assert.equal(error.status,503);assert.equal(error.httpStatus,503);assert.equal(error.requestedUrl,HOMEPAGE_URL);assert.equal(error.responseUrl,'https://other.example/unavailable');assert.equal(error.retryDelayMs,13000);assert.notEqual(error.abortRetries,true);return true}))
})
test('HTTP403 remains a terminal denial with original requested and response URLs',async()=>{
 let calls=0
 await withFetch(async()=>{calls++;return response({status:403})},async()=>assert.rejects(run(),error=>{assert.equal(error.status,403);assert.equal(error.abortRetries,true);assert.equal(error.requestedUrl,HOMEPAGE_URL);assert.equal(classifyScraperError(error).failureKind,'blocked_or_access_denied');return true}));assert.equal(calls,1)
})
test('a successful-status access challenge retains explicit headers and has no authority',async()=>{
 await withFetch(async()=>response({status:200,headers:new Headers({'cf-mitigated':'challenge'})}),async()=>assert.rejects(run(),error=>{assert.equal(error.status,200);assert.equal(error.accessChallenge,true);assert.equal(error.failureKind,'blocked_or_access_denied');assert.equal(error.lifecycleCleanupAllowed,false);assert.equal(error.sourceScopeComplete,false);return true}))
})
test('malformed original statuses do not become invented HTTP facts',async()=>{
 for(const status of [undefined,'502',0,600,NaN])await assert.rejects(run({fetchPage:async()=>({status,url:REDIRECTED_HOMEPAGE_URL,html:legacyHome.html})}),error=>{assert.match(error.message,/original HTTP status unavailable/);assert.equal(error.status,undefined);return true})
})
test('successful responses still require the exact redirect and publisher identity',async()=>{
 for(const page of [{...legacyHome,url:'https://other.example/'},{...legacyHome,html:'<title>Unrelated</title>'}])await assert.rejects(run({fetchPage:async()=>page}),error=>{assert.match(error.message,/redirected homepage no longer matches/);assert.equal(error.status,undefined);return true})
})
test('careers non200 and unexpected jobs-route status retain genuine HTTP metadata',async()=>{
 for(const target of [CAREERS_URL,JOBS_URL]){const calls=[];await assert.rejects(run({fetchPage:async url=>{calls.push(url);if(url===target)return {status:503,url,headers:new Headers({'retry-after':'7'}),html:'unavailable'};return url===HOMEPAGE_URL?legacyHome:legacyCareers}}),error=>{assert.equal(error.status,503);assert.equal(error.requestedUrl,target);assert.equal(error.retryDelayMs,7000);return true});assert.deepEqual(calls,target===CAREERS_URL?[HOMEPAGE_URL,CAREERS_URL]:[HOMEPAGE_URL,CAREERS_URL,JOBS_URL])}
})
test('a genuine successful but blank response cannot establish publisher or empty inventory',async()=>{
 let calls=0;await assert.rejects(run({fetchPage:async()=>{calls++;return {status:200,url:REDIRECTED_HOMEPAGE_URL,html:'<html><title>Fibe</title><body></body></html>'}}}),/redirected homepage no longer matches/);assert.equal(calls,1)
})
