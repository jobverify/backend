import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-observations-20261220.json.gz',import.meta.url)))),packets=fixture.packets,order=[0,1,2,3,4,0,1,2,3,4],provider=getScraperCatalog().find(p=>p.source==='beosoftware'),at='2026-12-19T21:20:00.000Z'
const entries=[['public',options=>run(options)],['registered',options=>createCatalogScraper(provider).run(options)]]
for(const [entry,collect]of entries)for(const [path,last]of [['success',9],['failure',2]])for(const reason of [Object.freeze({caller:'source-owned-final-cleanup'}),null,0])test(entry+' final '+path+' cleanup preserves exact caller '+String(reason),async()=>{
 const caller=new AbortController();let reads=0,cleanup=false,outcome
 const options={signal:caller.signal,requestIntervalMs:0,now:()=>at,fetchImpl:async(url,init)=>{
  const i=reads++,p=packets[order[i]];assert.ok(p);assert.equal(url,p.url)
  if(i===last)init.signal.addEventListener('abort',()=>{cleanup=true;caller.abort(reason)},{once:true})
  const denied=path==='failure'&&i===last
  return Object.defineProperties(new Response(denied||p.bodyNotRead?null:Buffer.from(p.bodyBase64,'base64'),{status:denied?403:p.status,headers:p.headers}),{url:{value:p.finalURL},redirected:{value:p.redirected}})
 }}
 try{await collect(options);outcome={returned:true}}catch(error){outcome={returned:false,error}}
 assert.equal(reads,last+1);assert.equal(cleanup,true);assert.equal(caller.signal.aborted,true);assert.equal(outcome.returned,false);assert.equal(outcome.error,reason)
})
for(const [entry,collect]of entries)test(entry+' healthy caller remains live after source-owned cleanup',async()=>{
 const caller=new AbortController();let reads=0
 const jobs=await collect({signal:caller.signal,requestIntervalMs:0,now:()=>at,fetchImpl:async(url,init)=>{const p=packets[order[reads++]];assert.ok(p);assert.equal(url,p.url);assert.equal(init.credentials,'omit');return Object.defineProperties(new Response(p.bodyNotRead?null:Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),{url:{value:p.finalURL},redirected:{value:p.redirected}})}})
 assert.equal(reads,10);assert.equal(caller.signal.aborted,false);assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.heldRoleCount,3);assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false);assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
})
