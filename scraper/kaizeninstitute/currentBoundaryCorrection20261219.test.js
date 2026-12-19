import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {run,createKaizenInstituteScraper} from './script.js'
import {createCurrentReader} from './currentRead20261219.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
const HOME='https://kaizen.com/in/',provider=getScraperCatalog().find(row=>row.source==='kaizeninstitute'),readerEntry=async options=>{let io;try{io=createCurrentReader(options,[[HOME,'metadata-probe']]);return await io.read(HOME)}finally{io?.close()}},fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-documents-20261219.json.gz',import.meta.url))))
const currentResponse=url=>{const packet=fixture.packets.find(packet=>packet.url===url);return Object.defineProperty(new Response(Buffer.from(packet.bodyBase64,'base64'),{status:packet.status,headers:packet.headers}),'url',{value:packet.finalUrl})}
for(const [entry,start]of [['public',run],['factory',options=>createKaizenInstituteScraper().run(options)],['registered',options=>createCatalogScraper(provider).run(options)],['reader',readerEntry]])test(`${entry}: same immutable known-budget input stops later option getter`,async t=>{
 let clock=0,HTTP=0,later=0;const secondary=Error('Later option after known source expiry');t.mock.method(performance,'now',()=>clock)
 await assert.rejects(start({fetchImpl:async()=>{HTTP++;throw Error('No HTTP expected')},requestIntervalMs:0,get sourceTimeoutMs(){clock=150;return 100},get requestTimeoutMs(){later++;throw secondary}}),error=>error.name==='TimeoutError');assert.equal(HTTP,0);assert.equal(later,0)
})
for(const stage of ['url','headers'])test(`same immutable observed403 input retains status before unreadable ${stage}`,async()=>{
 let HTTP=0,bodyReads=0,disposals=0;const secondary=Error('Unreadable '+stage+' after observed403'),response={status:403,get url(){if(stage==='url')throw secondary;return HOME},get headers(){throw secondary},body:{getReader(){bodyReads++;throw Error('Denied body')},cancel(){disposals++;return Promise.resolve()}}},io=createCurrentReader({sourceTimeoutMs:1000,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async()=>{HTTP++;return response}},[[HOME,'metadata-probe']])
 try{await assert.rejects(io.read(HOME),error=>error.status===403&&error.httpStatus===403&&error.cause===secondary&&error.responseMetadataIncomplete===true)}finally{io.close()}
 const receipt=io.stats().receipts[0];assert.equal(receipt.status,403);assert.equal(HTTP,1);assert.equal(bodyReads,0);assert.equal(disposals,1);assert.equal(Object.hasOwn(receipt,'headers'),false);if(stage==='url')assert.equal(Object.hasOwn(receipt,'finalURL'),false)
})
test('same immutable pending observer input waits until the source deadline',async()=>{
 let HTTP=0,auditEntered=0,auditSettled=false;const pending=new Promise(()=>{})
 await assert.rejects(run({sourceTimeoutMs:1000,requestTimeoutMs:1000,requestIntervalMs:0,onAudit(){auditEntered++;return pending.finally(()=>{auditSettled=true})},fetchImpl:async url=>{HTTP++;const packet=fixture.packets.find(packet=>packet.url===url);assert.ok(packet);return Object.defineProperty(new Response(Buffer.from(packet.bodyBase64,'base64'),{status:packet.status,headers:packet.headers}),'url',{value:packet.finalUrl})}}),error=>error.name==='TimeoutError')
 assert.equal(HTTP,4);assert.equal(auditEntered,1);assert.equal(auditSettled,false)
})
test('same immutable source50/getReader60 input never invokes the expired body read',async t=>{
 let clock=0,bodyReads=0,disposals=0;t.mock.method(performance,'now',()=>clock);const reader={read(){bodyReads++;throw Error('Body read after source expiry')},cancel(){disposals++},releaseLock(){}},io=createCurrentReader({sourceTimeoutMs:50,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async()=>({status:200,url:HOME,headers:new Headers({'content-type':'text/html'}),body:{getReader(){clock=60;return reader},cancel(){disposals++}}})},[[HOME,'metadata-probe']])
 try{await assert.rejects(io.read(HOME),error=>error.name==='TimeoutError')}finally{io.close()}assert.equal(bodyReads,0);assert.equal(disposals,1)
})
for(const [entry,start]of [['public',run],['factory',options=>createKaizenInstituteScraper().run(options)],['registered',options=>createCatalogScraper(provider).run(options)],['reader',readerEntry]])for(const reason of [null,Object.freeze({opaque:'known-budget'})])test(`${entry}: caller beats newly known elapsed budget and later getters`,async t=>{
 let clock=0,later=0,HTTP=0;const controller=new AbortController();t.mock.method(performance,'now',()=>clock)
 let caught=false;try{await start({signal:controller.signal,fetchImpl:async()=>{HTTP++},get sourceTimeoutMs(){clock=150;controller.abort(reason);return 100},get requestTimeoutMs(){later++;throw Error('Secondary')}})}catch(error){caught=true;assert.equal(error,reason)}assert.equal(caught,true);assert.equal(later,0);assert.equal(HTTP,0)
})
for(const [entry,start]of [['public',run],['reader',readerEntry]])test(`${entry}: timely option failure identity remains exact`,async t=>{
 let clock=0,HTTP=0;const reason=Object.freeze({opaque:'timely-option'});t.mock.method(performance,'now',()=>clock)
 await assert.rejects(start({fetchImpl:async()=>{HTTP++},get sourceTimeoutMs(){clock=50;return 100},get requestTimeoutMs(){throw reason}}),error=>error===reason);assert.equal(HTTP,0)
})
for(const stage of ['url','headers'])test(`actual expiry in ${stage} metadata overrides unqualified prior403`,async t=>{
 let clock=0,bodyReads=0,disposals=0;t.mock.method(performance,'now',()=>clock);const secondary=Error('Late metadata'),response={status:403,get url(){if(stage==='url'){clock=60;throw secondary}return HOME},get headers(){clock=60;throw secondary},body:{getReader(){bodyReads++},cancel(){disposals++}}},io=createCurrentReader({sourceTimeoutMs:50,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async()=>response},[[HOME,'metadata-probe']])
 try{await assert.rejects(io.read(HOME),error=>error.name==='TimeoutError'&&error.status===undefined)}finally{io.close()}assert.equal(bodyReads,0);assert.equal(disposals,1);assert.equal(io.stats().receipts[0].status,403)
})
test('a known response identity conflict remains hard before a later headers getter',async()=>{
 let headers=0,disposals=0;const io=createCurrentReader({sourceTimeoutMs:1000,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async()=>({status:403,url:'https://example.com/',get headers(){headers++;throw Error('Later header')},body:{cancel(){disposals++}}})},[[HOME,'metadata-probe']])
 try{await assert.rejects(io.read(HOME),error=>error.status===403&&error.failureKind==='parser_or_contract_error'&&error.softFailure===false&&error.responseUrl==='https://example.com/')}finally{io.close()}assert.equal(headers,0);assert.equal(disposals,1)
})
for(const reason of [null,0,Object.freeze({opaque:'denial-metadata'})])test(`caller reason ${reason===null?'null':reason===0?'zero':'opaque'} wins incomplete-denial cleanup`,async()=>{
 const controller=new AbortController(),secondary=Error('Header unavailable'),io=createCurrentReader({signal:controller.signal,sourceTimeoutMs:1000,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async()=>({status:403,url:HOME,get headers(){throw secondary},body:{cancel(){controller.abort(reason);return new Promise(()=>{})}}})},[[HOME,'metadata-probe']])
 let caught=false;try{await io.read(HOME)}catch(error){caught=true;assert.equal(error,reason)}finally{try{io.close()}catch(error){assert.equal(error,reason)}}assert.equal(caught,true)
})
test('incomplete timely403 survives cleanup-only expiry',async t=>{
 let clock=0,disposals=0;t.mock.method(performance,'now',()=>clock);const secondary=Error('Missing headers'),io=createCurrentReader({sourceTimeoutMs:50,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async()=>({status:403,url:HOME,get headers(){throw secondary},body:{cancel(){disposals++;clock=60;return new Promise(()=>{})}}})},[[HOME,'metadata-probe']])
 try{await assert.rejects(io.read(HOME),error=>error.status===403&&error.httpStatus===403&&error.cause===secondary)}finally{io.close()}assert.equal(disposals,1)
})
test('metadata callback preserves known403 before unreadable URL without accessing HTML',async()=>{
 let body=0;const secondary=Error('No response URL')
 await assert.rejects(run({requestIntervalMs:0,fetchPage:async()=>({status:403,get url(){throw secondary},headers:{},get html(){body++;throw Error('No denied HTML')}})}),error=>error.status===403&&error.cause===secondary);assert.equal(body,0)
})
for(const mode of ['resolve','reject','then-getter','then-throw','then-cycle'])test(`audit observer ${mode} is awaited with exact rejection or completion`,async()=>{
 const reason=Object.freeze({opaque:mode});let entered=0,completed=0
 const onAudit=()=>{entered++;if(mode==='resolve')return Promise.resolve().then(()=>{completed++});if(mode==='reject')return Promise.reject(reason);if(mode==='then-getter')return{get then(){throw reason}};if(mode==='then-throw')return{then(){throw reason}};const cycle={then(resolve){resolve(cycle)}};return cycle}
 const pending=run({fetchImpl:async url=>currentResponse(url),requestIntervalMs:0,onAudit})
 if(mode==='resolve'){const jobs=await pending;assert.equal(jobs.length,0);assert.equal(completed,1)}else await assert.rejects(pending,error=>mode==='then-cycle'?error instanceof TypeError:error===reason)
 assert.equal(entered,1)
})
test('expired then getter cannot invoke the later observer then method',async t=>{
 let clock=0,thenCalls=0;t.mock.method(performance,'now',()=>clock)
 await assert.rejects(run({fetchImpl:async url=>currentResponse(url),sourceTimeoutMs:50,requestIntervalMs:0,onAudit(){return{get then(){clock=60;return()=>{thenCalls++}}}}}),error=>error.name==='TimeoutError');assert.equal(thenCalls,0)
})
test('caller cancellation during an asynchronous audit observer retains exact identity',async()=>{
 const controller=new AbortController(),reason=Object.freeze({opaque:'async-observer'})
 await assert.rejects(run({fetchImpl:async url=>currentResponse(url),requestIntervalMs:0,signal:controller.signal,onAudit(){return Promise.resolve().then(()=>{controller.abort(reason);throw Error('Secondary rejection')})}}),error=>error===reason)
})
test('remaining source deadline applies after asynchronous reader acquisition too',async t=>{
 let clock=0,reads=0,disposals=0;t.mock.method(performance,'now',()=>clock);const reader={read(){reads++;throw Error('Expired read')},cancel(){disposals++},releaseLock(){}},io=createCurrentReader({sourceTimeoutMs:50,requestTimeoutMs:1000,requestIntervalMs:0,fetchImpl:async()=>({status:200,url:HOME,headers:new Headers({'content-type':'text/html'}),body:{async getReader(){clock=60;return reader},cancel(){disposals++}}})},[[HOME,'metadata-probe']])
 try{await assert.rejects(io.read(HOME),error=>error.name==='TimeoutError')}finally{io.close()}assert.equal(reads,0);assert.equal(disposals,1)
})
