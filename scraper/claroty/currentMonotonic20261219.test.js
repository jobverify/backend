import test from 'node:test'
import assert from 'node:assert/strict'
import {createFirstPartyComeetProxyScraper} from '../../scraper-support/utils/firstPartyComeetProxyInventory.js'
const config={source:'claroty',companyName:'Claroty',companyDomain:'claroty.com',careersURL:'https://claroty.com/careers',listingURL:'https://claroty.com/open-positions',nativeCompanyUid:'F2.004',nativeSlug:'Claroty',primaryClientURL:'https://claroty.com/build/assets/current.js',primaryClientSHA256:'0'.repeat(64),sourceTimeoutMs:360000}
const response=body=>Object.defineProperty(new Response(body,{headers:{'content-type':'text/html'}}),'url',{value:config.careersURL})
for(const kind of ['fulfilled','rejected'])test('Comeet monotonic source deadline holds synchronously late '+kind+' fetch with one read',async t=>{
 let clock=0,reads=0,cancels=0;t.mock.method(performance,'now',()=>clock)
 const r=response('<a href="/open-positions">View Openings</a>');t.mock.method(r.body,'cancel',async()=>{cancels++})
 t.mock.method(globalThis,'fetch',()=>{reads++;clock=360001;if(kind==='rejected')throw Error('Late transport rejection');return r})
 await assert.rejects(createFirstPartyComeetProxyScraper(config).run(),e=>e.name==='TimeoutError');assert.equal(reads,1);if(kind==='fulfilled')assert.equal(cancels,1)
})
test('Comeet caller reason wins when blocking transport passes deadline and aborts caller',async t=>{
 let clock=0;const c=new AbortController(),reason={cancel:'exact-caller'};t.mock.method(performance,'now',()=>clock)
 t.mock.method(globalThis,'fetch',()=>{clock=360001;c.abort(reason);throw Error('Late transport error')})
 await assert.rejects(createFirstPartyComeetProxyScraper(config).run({signal:c.signal}),e=>e===reason)
})
for(const stage of ['fetch','reader'])test('Comeet configured overall deadline bounds noncooperative '+stage,async t=>{
 const timers=[];t.mock.method(AbortSignal,'timeout',()=>{const c=new AbortController();timers.push(c);return c.signal})
 let reading=false;const reader={read:()=>{reading=true;return new Promise(()=>{})},cancel:async()=>{},releaseLock:()=>{}}
 t.mock.method(globalThis,'fetch',()=>stage==='fetch'?new Promise(()=>{}):{status:200,url:config.careersURL,headers:new Headers({'content-type':'text/html'}),body:{getReader:()=>reader}})
 const pending=createFirstPartyComeetProxyScraper(config).run();pending.catch(()=>{});const reason=new DOMException('Controlled source deadline','TimeoutError')
 for(let i=0;i<20&&(stage==='reader'&&!reading);i++)await Promise.resolve()
 if(stage==='reader')assert.equal(reading,true,'A real owned pending body read reached the noncooperative boundary')
 timers[0].abort(reason)
 let timer;try{const outcome=await Promise.race([pending.then(()=>null,e=>e),new Promise(resolve=>{timer=setTimeout(()=>resolve('unbounded'),50)})]);assert.equal(outcome,reason)}finally{clearTimeout(timer)}
})
test('Comeet received in-budget denial survives bounded cleanup crossing deadline',async t=>{
 let clock=0,cancels=0,reads=0;t.mock.method(performance,'now',()=>clock)
 t.mock.method(globalThis,'fetch',()=>{reads++;return{status:403,url:config.careersURL,headers:new Headers({'content-type':'text/html'}),body:{cancel:()=>{cancels++;clock=360001;return Promise.resolve()}}}})
 await assert.rejects(createFirstPartyComeetProxyScraper(config).run(),e=>e.status===403&&/HTTP unavailable/.test(e.message));assert.equal(reads,1);assert.equal(cancels,1)
})
test('Comeet late denial headers remain a timeout and dispose the owned body',async t=>{
 let clock=0,cancels=0;t.mock.method(performance,'now',()=>clock)
 t.mock.method(globalThis,'fetch',()=>{clock=360001;return{status:403,body:{cancel:async()=>{cancels++}}}})
 await assert.rejects(createFirstPartyComeetProxyScraper(config).run(),e=>e.name==='TimeoutError');assert.equal(cancels,1)
})
