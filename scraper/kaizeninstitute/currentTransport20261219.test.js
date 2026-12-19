import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {setTimeout as delay} from 'node:timers/promises'
import {run,HOMEPAGE_URL,CAREERS_URL,createKaizenInstituteScraper} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const packets=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-documents-20261219.json.gz',import.meta.url)))).packets,provider=getScraperCatalog().find(provider=>provider.source==='kaizeninstitute')
const never=()=>new Promise(()=>{}),spin=ms=>{const started=performance.now();while(performance.now()-started<ms){/* synchronous test boundary */}},original=url=>packets.find(packet=>packet.url===url)
function response(url,body){const packet=original(url);return Object.defineProperty(new Response(body??Buffer.from(packet.bodyBase64,'base64'),{status:200,headers:packet.headers}),'url',{value:url})}
const options=fetchImpl=>({fetchImpl,requestIntervalMs:0,sourceTimeoutMs:1000,requestTimeoutMs:500})
for(const status of [401,403,429])for(const stalled of [false,true])test(`HTTP${status} before ${stalled?'stalled':'finite'} body: zero reads, one owned disposal`,async()=>{
 let reads=0,cancels=0,calls=0
 const fetchImpl=async url=>{calls++;return{status,url,headers:new Headers({'content-type':'text/html'}),body:{getReader(){reads++;throw Error('Denied body must not be read')},cancel(){cancels++;return stalled?never():undefined}},text(){reads++;return never()}}}
 await assert.rejects(run(options(fetchImpl)),error=>error.status===status&&error.failureKind==='blocked_or_access_denied'&&error.lifecycleCleanupAllowed===false)
 await delay(0);assert.equal(calls,1);assert.equal(reads,0);assert.equal(cancels,1)
})
test('challenge headers qualify denial before any body read',async()=>{
 let reads=0,cancels=0
 await assert.rejects(run(options(async url=>({status:200,url,headers:new Headers({'cf-mitigated':'challenge'}),body:{getReader(){reads++;throw Error('body')},cancel(){cancels++}}}))),error=>error.accessChallenge===true&&error.failureKind==='blocked_or_access_denied')
 await delay(0);assert.equal(reads,0);assert.equal(cancels,1)
})
for(const clock of ['source','request'])test(`synchronously late403 metadata remains ${clock} timeout`,async()=>{
 let calls=0
 const fetchImpl=async url=>({get status(){calls++;spin(30);return 403},url,headers:new Headers(),body:{cancel(){}}})
 await assert.rejects(run({...options(fetchImpl),sourceTimeoutMs:clock==='source'?10:1000,requestTimeoutMs:clock==='request'?10:500}),error=>error.name==='TimeoutError'&&error.status===undefined);assert.equal(calls,1)
})
for(const phase of ['fetch','body','text'])test(`never-settling ignored-signal ${phase} is deadline bounded`,async()=>{
 let cancels=0
 const fetchImpl=phase==='fetch'?never:async url=>phase==='body'?{status:200,url,headers:new Headers({'content-type':'text/html'}),body:{getReader(){return{read:never,cancel(){cancels++},releaseLock(){}}},cancel(){cancels++}}}:{status:200,url,headers:new Headers({'content-type':'text/html'}),text:never}
 const started=performance.now();await assert.rejects(run({...options(fetchImpl),requestTimeoutMs:20}),error=>error.name==='TimeoutError');assert.ok(performance.now()-started<1000);if(phase==='body')assert.equal(cancels,1)
})
for(const outcome of ['late403','reject'])test(`late ignored-signal ${outcome} cannot replace source expiry`,async()=>{
 let cancels=0
 const fetchImpl=async url=>{await delay(35);if(outcome==='reject')throw Error('late rejection');return{status:403,url,headers:new Headers(),body:{cancel(){cancels++}}}}
 await assert.rejects(run({...options(fetchImpl),sourceTimeoutMs:10}),error=>error.name==='TimeoutError');await delay(45);assert.equal(cancels,outcome==='late403'?1:0)
})
for(const reason of [null,0,Object.freeze({opaque:'caller'})])test(`caller retains exact ${reason===null?'null':reason===0?'zero':'frozen'} reason during denial disposal`,async()=>{
 const controller=new AbortController()
 const fetchImpl=async url=>({status:403,url,headers:new Headers(),body:{cancel(){controller.abort(reason);return never()}}})
 let caught=false;try{await run({...options(fetchImpl),signal:controller.signal})}catch(error){caught=true;assert.equal(error,reason)}assert.equal(caught,true)
})
test('a timely admitted403 survives cleanup-only source expiry',async()=>{
 let cancels=0
 const fetchImpl=async url=>({status:403,url,headers:new Headers(),body:{cancel(){cancels++;spin(30);return never()}}})
 await assert.rejects(run({...options(fetchImpl),sourceTimeoutMs:15}),error=>error.status===403&&error.failureKind==='blocked_or_access_denied');assert.equal(cancels,1)
})
for(const reason of [null,0,Object.freeze({opaque:'cleanup'})])test(`natural final owner cleanup preserves ${reason===null?'null':reason===0?'zero':'opaque'} caller cancellation`,async()=>{
 const controller=new AbortController();let reads=0
 const fetchImpl=async(url,init)=>{reads++;if(reads===4)init.signal.addEventListener('abort',()=>controller.abort(reason),{once:true});return response(url)}
 let caught=false;try{await run({...options(fetchImpl),signal:controller.signal})}catch(error){caught=true;assert.equal(error,reason)}assert.equal(caught,true);assert.equal(reads,4)
})
for(const phase of ['sourceTimeoutMs','fetchPage','signal'])test(`absolute entry precedes slow ${phase} getter and issues zero HTTP`,async()=>{
 let calls=0;const input={...options(async()=>{calls++;throw Error('no read')}),sourceTimeoutMs:10}
 Object.defineProperty(input,phase,{get(){spin(30);return phase==='sourceTimeoutMs'?10:undefined}})
 await assert.rejects(run(input),error=>error.name==='TimeoutError');assert.equal(calls,0)
})
for(const entry of ['public','factory','registered'])for(const reason of [null,Object.freeze({opaque:'getter'})])test(`${entry} abort in transport getter stops all later getters and preserves ${reason===null?'null':'opaque'}`,async()=>{
 const controller=new AbortController();let later=0,calls=0
 const input={get signal(){return controller.signal},get fetchPage(){controller.abort(reason);return undefined},get fetchImpl(){later++;return async()=>{calls++}}}
 let caught=false;try{await(entry==='public'?run(input):entry==='factory'?createKaizenInstituteScraper().run(input):createCatalogScraper(provider).run(input))}catch(error){caught=true;assert.equal(error,reason)}assert.equal(caught,true);assert.equal(later,0);assert.equal(calls,0)
})
for(const key of ['requestTimeoutMs','onAudit'])test(`abort in ${key} getter stops the next option getter`,async()=>{
 const controller=new AbortController(),reason=Object.freeze({key});let next=0
 const input={signal:controller.signal,fetchImpl:async()=>{throw Error('No HTTP')},get [key](){controller.abort(reason);return undefined}}
 Object.defineProperty(input,key==='requestTimeoutMs'?'requestIntervalMs':'fetchText',{get(){next++;throw Error('later getter')}})
 await assert.rejects(run(input),error=>error===reason);assert.equal(next,0)
})
test('current unreviewed hidden and executable carriers stay raw and unqualified',async()=>{
 const fetchImpl=async url=>response(url,Buffer.from(original(url).bodyBase64,'base64').toString().replace('</body>','<style>a{display:none}</style><script>window.unreviewed=true</script></body>'))
 const jobs=await run(options(fetchImpl));assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.browserQualified,false);assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.ok(Buffer.from(jobs.nativeCollectionEvidence.documents[1].original.bodyBase64,'base64').toString().includes('window.unreviewed=true'))
})
test('changed closing recruitment carrier cannot qualify a stable document pair',async()=>{
 let reads=0
 const fetchImpl=async url=>{reads++;return reads===4?response(url,Buffer.from(original(url).bodyBase64,'base64').toString().replace('mailto:in@kaizen.com','mailto:unrelated@example.com')):response(url)}
 await assert.rejects(run(options(fetchImpl)),/recruitment document changed/);assert.equal(reads,4)
})
for(const mutation of ['invalid','oversized','utf8'])test(`${mutation} original body chunks fail closed`,async()=>{
 const chunk=mutation==='invalid'?[1,2]:mutation==='oversized'?new Uint8Array(16*1024*1024+1):new Uint8Array([0xff]);let once=false,cancels=0
 const fetchImpl=async url=>({status:200,url,headers:new Headers({'content-type':'text/html'}),body:{getReader(){return{read:async()=>once?{done:true}:(once=true,{done:false,value:chunk}),cancel(){cancels++},releaseLock(){}}}}})
 await assert.rejects(run(options(fetchImpl)),/chunk|byte ceiling|encoded data|encoding/i);assert.equal(cancels,mutation==='utf8'?0:1)
})
test('audit callback cancellation has exact caller priority',async()=>{
 const controller=new AbortController(),reason=Object.freeze({opaque:'audit'})
 await assert.rejects(run({...options(async url=>response(url)),signal:controller.signal,onAudit(){controller.abort(reason)}}),error=>error===reason)
})
test('audit callback elapsed time remains part of the source deadline',async()=>{
 await assert.rejects(run({...options(async url=>response(url)),sourceTimeoutMs:30,onAudit(){spin(50)}}),error=>error.name==='TimeoutError')
})
for(const reason of [null,0,Object.freeze({opaque:'attachment'})])test(`final audit attachment preserves ${reason===null?'null':reason===0?'zero':'opaque'} caller reason`,async t=>{
 const controller=new AbortController(),originalDefine=Object.defineProperty
 t.mock.method(Object,'defineProperty',function(target,key,descriptor){const result=Reflect.apply(originalDefine,Object,[target,key,descriptor]);if(key==='nativeCollectionEvidence'&&descriptor.value?.source==='kaizeninstitute')controller.abort(reason);return result})
 let caught=false;try{await run({...options(async url=>response(url)),signal:controller.signal})}catch(error){caught=true;assert.equal(error,reason)}assert.equal(caught,true)
})
test('final audit attachment time remains in the source budget',async t=>{
 const originalDefine=Object.defineProperty
 t.mock.method(Object,'defineProperty',function(target,key,descriptor){const result=Reflect.apply(originalDefine,Object,[target,key,descriptor]);if(key==='nativeCollectionEvidence'&&descriptor.value?.source==='kaizeninstitute')spin(50);return result})
 await assert.rejects(run({...options(async url=>response(url)),sourceTimeoutMs:30}),error=>error.name==='TimeoutError')
})
test('natural final cleanup elapsed time cannot release a success after its source deadline',async()=>{
 let calls=0;const fetchImpl=async(url,init)=>{calls++;if(calls===4)init.signal.addEventListener('abort',()=>spin(50),{once:true});return response(url)}
 await assert.rejects(run({...options(fetchImpl),sourceTimeoutMs:30}),error=>error.name==='TimeoutError');assert.equal(calls,4)
})
for(const bounds of [{sourceTimeoutMs:0},{requestTimeoutMs:0},{sourceTimeoutMs:180001},{requestTimeoutMs:15001},{requestIntervalMs:-1}])test(`invalid current request bounds ${JSON.stringify(bounds)} issue no read`,async()=>{
 let calls=0;await assert.rejects(run({...options(async()=>{calls++;throw Error('No read')}),...bounds}),/request bounds/);assert.equal(calls,0)
})
test('mixed legacy/current callbacks and metadata-free callbacks are rejected',async()=>{
 await assert.rejects(run({...options(async()=>{}),fetchPage:async()=>{}}),/mixed/)
 await assert.rejects(run({fetchPage:async()=>'<html>body only</html>',requestIntervalMs:0}),/metadata/)
})
test('full current original body metadata binds URL identity before parsing',async()=>{
 await assert.rejects(run(options(async()=>({status:200,url:CAREERS_URL,headers:new Headers(),body:null}))),error=>error.failureKind==='parser_or_contract_error'&&error.responseUrl===CAREERS_URL)
})
test('the source uses exact fixed GETs, manual redirects, omitted credentials and identity encoding',async()=>{
 const calls=[],fetchImpl=async(url,init)=>{assert.equal(init.method,'GET');assert.equal(init.body,undefined);assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(new Headers(init.headers).get('accept-encoding'),'identity');calls.push(url);return response(url)}
 const jobs=await run(options(fetchImpl));assert.deepEqual(calls,[HOMEPAGE_URL,CAREERS_URL,HOMEPAGE_URL,CAREERS_URL]);assert.equal(jobs.nativeCollectionEvidence.companyTotal,null)
})
