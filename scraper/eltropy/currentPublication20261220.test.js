import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
globalThis.fetch=async()=>{throw Error('No physical requests in Eltropy tests')}
const {run}=await import('./script.js')
const {getScraperCatalog,createCatalogScraper}=await import('../../scraper-support/providers/index.js')
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-public-20261220.json.gz',import.meta.url)))),BOARD='https://job-boards.greenhouse.io/eltropyinc'
const packets=new Map([[BOARD,fixture.board],...fixture.details.map(p=>[p.requestedURL,p])])
function transport(change){const calls=[];return{calls,fetchImpl:async(url,init)=>{calls.push(url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');const p=packets.get(url);assert(p,'Only currently declared URLs');let text=Buffer.from(p.bodyBase64,'base64').toString('utf8');text=change?.(url,text,calls.length)??text;return Object.defineProperty(new Response(text,{status:200,headers:p.headers}), 'url',{value:url})}}}
test('current configured native cohort returns explicit India full criteria without the denied corporate prerequisite',async()=>{
 const io=transport(),jobs=await run({...io,requestIntervalMs:0});assert.equal(jobs.length,1);assert.equal(io.calls.length,10);assert.equal(io.calls[0],BOARD);assert(io.calls.every(u=>!u.startsWith('https://eltropy.com/')));assert.equal(jobs[0].jobId,4451602009);assert.equal(jobs[0].country,'India');assert.equal(jobs[0].city,null);assert.equal(jobs[0].sourceDetailComplete,true);assert.match(jobs[0].jobDescription,/5-10 years/);assert.equal(jobs[0].postingDate,'2026-10-14');assert.equal(jobs.nativeCollectionEvidence.opening.details.length,4);assert.equal(jobs.nativeCollectionEvidence.closing.details.length,4);assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,true);assert.equal(jobs.nativeCollectionEvidence.companyGlobalTotal,null);assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
})
test('default global transport stops at the configured native denial without corporate or recovery reads',async()=>{
 const old=globalThis.fetch,calls=[];let bodyReads=0
 globalThis.fetch=async(url,init)=>{calls.push(url);assert.equal(url,BOARD);assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');return{status:403,url,headers:new Headers(),get body(){return{cancel:async()=>{}}},text(){bodyReads++;throw Error('Denied entity must be unread')}}}
 try{await assert.rejects(run(),e=>e.status===403||e.httpStatus===403);assert.deepEqual(calls,[BOARD]);assert.equal(bodyReads,0)}finally{globalThis.fetch=old}
})
test('changed closing India criteria are retained but never emit the stale opening role',async()=>{
 const io=transport((url,html,at)=>at>5&&url.endsWith('/4451602009')?html.replaceAll('5-10 years','7-12 years'):html),jobs=await run({...io,requestIntervalMs:0});assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,false);assert(jobs.nativeCollectionEvidence.holds.some(r=>r.jobId===4451602009));assert.match(jobs.nativeCollectionEvidence.closing.details[0].text,/7-12 years/)
})
test('city-only listing and detail labels cannot become India by audience or city inference',async()=>{
 const io=transport((_url,html)=>html.replaceAll('India','Bengaluru')),jobs=await run({...io,requestIntervalMs:0});assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,null);assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false);assert(jobs.nativeCollectionEvidence.holds.some(r=>r.reason.includes('country')))
})
test('hidden native criteria are held while every original remains retained',async()=>{
 const io=transport((url,html)=>url.endsWith('/4451602009')?html.replace('</head>','<style>.job__description{display:none}</style></head>'):html),jobs=await run({...io,requestIntervalMs:0});assert.equal(jobs.length,0);assert.equal(jobs.nativeCollectionEvidence.opening.details.length,4);assert.equal(jobs.nativeCollectionEvidence.publicInventoryComplete,false)
})
test('default registered global-fetch path preserves current holds without unreviewed recovery',async t=>{
 let mono=0;t.mock.method(performance,'now',()=>mono)
 const io=transport((_url,html)=>html.replaceAll('India','Bengaluru')),old=globalThis.fetch
 globalThis.fetch=async(...args)=>{mono+=1100;return io.fetchImpl(...args)}
 try{const provider=getScraperCatalog().find(p=>p.source==='eltropy'),jobs=await createCatalogScraper(provider).run();assert.equal(jobs.length,0);assert.equal(io.calls.length,10);assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false);assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,false);assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,null)}finally{globalThis.fetch=old}
})
test('source clock starts before option getters and stops later options',async t=>{
 let mono=0,later=0;t.mock.method(performance,'now',()=>mono)
 await assert.rejects(run({get sourceTimeoutMs(){mono=50;return 10},get requestTimeoutMs(){later++;return 1}}),{name:'TimeoutError'});assert.equal(later,0)
})
test('late denial headers preserve request timeout while disposing unread body',async t=>{
 let mono=0,cancelled=0,textReads=0;t.mock.method(performance,'now',()=>mono)
 await assert.rejects(run({sourceTimeoutMs:1000,requestTimeoutMs:10,requestIntervalMs:0,fetchImpl:async url=>{mono=20;return{status:403,url,headers:new Headers(),body:{cancel:async()=>{cancelled++}},text(){textReads++}}}}),{name:'TimeoutError'});assert(cancelled>=1);assert.equal(textReads,0)
})
test('caller reason wins when final native audit attachment aborts completion',async()=>{
 const io=transport(),caller=new AbortController(),reason=Object.freeze({finalAudit:true}),define=Object.defineProperty
 Object.defineProperty=function(target,key,descriptor){const value=Reflect.apply(define,Object,[target,key,descriptor]);if(Array.isArray(target)&&key==='nativeCollectionEvidence'&&descriptor.value?.closing?.details?.length===4)caller.abort(reason);return value}
 let caught;try{await run({...io,requestIntervalMs:0,signal:caller.signal})}catch(error){caught=error}finally{Object.defineProperty=define}
 assert.equal(caught,reason);assert.equal(io.calls.length,10)
})
test('default registered denial remains the physical HTTP failure with one unread read',async()=>{
 const old=globalThis.fetch,calls=[];let consumed=0
 globalThis.fetch=async(url,init)=>{calls.push(url);assert.equal(url,BOARD);assert.equal(init.redirect,'manual');return{status:429,url,headers:new Headers(),body:{cancel:async()=>{}},text(){consumed++}}}
 try{const provider=getScraperCatalog().find(p=>p.source==='eltropy');await assert.rejects(createCatalogScraper(provider).run(),e=>e.status===429||e.httpStatus===429);assert.deepEqual(calls,[BOARD]);assert.equal(consumed,0)}finally{globalThis.fetch=old}
})
