import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readCurrentBoard,readCurrentAuthority,runCurrentConfiguredBoard} from './currentConfiguredBoard20261120.js'
import {readPositiveDetail} from './currentPositiveBoard20261206.js'
import {createCurrentReader} from './currentRead20261120.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-facets-full-20261219.json.gz',import.meta.url))))
const HOME='https://www.getswym.com/',CAREERS=HOME+'careers',BOARD='https://wellfound.com/company/swym/jobs'
const original=url=>Buffer.from(fixture.packets.find(p=>p.requestedUrl===url).bodyBase64,'base64').toString('utf8')
const board=readCurrentBoard(original(BOARD)),entry=board.nativeJobs[0],detail=original(entry.url)
const burn=ms=>{const end=performance.now()+ms;while(performance.now()<end){/* Starve timer delivery deliberately. */}}
const appendCriteria=extra=>{
 let html=detail
 const schema=readNativeDocument(html).nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')[0],data=JSON.parse(schema.raw)
 data.description+=extra;html=html.replace(schema.raw,JSON.stringify(data).replaceAll('<','\\u003c'))
 const node=readNativeDocument(html,{sourceRanges:true}).nodes(n=>n.attrs.id==='job-description')[0]
 return html.slice(0,node.sourceCloseStart)+extra+html.slice(node.sourceCloseStart)
}
test('genuine independently captured criteria retain the reviewed culture link and every original field',()=>{
 const value=readPositiveDetail(detail,entry,board)
 assert.equal(value.fullOriginalCriteriaQualified,true);assert.equal(value.descriptionHTML,value.model.description)
 assert.ok(value.description.includes('Round 6 - HR Call'));assert.ok(value.description.includes('https://stories.getswym.com/'))
})
for(const [label,markup] of [
 ['external mandatory specification','<p>Mandatory qualifications and complete application requirements: <a href="https://example.invalid/role-specification">read the full job requirements</a></p>'],
 ['encoded mandatory PDF','<p>Additional mandatory criteria: <a href="https://example.invalid/requirements%2epdf">required qualifications attachment</a></p>'],
 ['same-host unread mandatory specification','<p>Mandatory eligibility: <a href="https://stories.getswym.com/requirements">required qualifications</a></p>'],
 ['reviewed URL repurposed as mandatory criteria','<p>Mandatory eligibility requirements: <a href="https://stories.getswym.com/p/swymming-not-sinking-a-guide-to-our?utm_source=publication-search" target="_blank" rel="nofollow">https://stories.getswym.com/p/swymming-not-sinking-a-guide-to-our?utm_source=publication-search</a></p>'],
 ['media carrier','<p><img src="https://example.invalid/requirements.png" alt="Required eligibility"></p>'],
])test('matching schema and rendered criteria hold '+label,()=>{
 const mutated=appendCriteria(markup);assert.ok(mutated.includes(markup));assert.throws(()=>readPositiveDetail(mutated,entry,board),e=>e.failureKind==='parser_or_contract_error')
})
for(const page of [HOME,CAREERS])for(const event of [
 `onload="location.href='https://other.example/jobs'"`,
 `onload="window['loc'+'ation']['href']='https://other.example/jobs'"`,
 `onpageshow="location.replace('https://other.example/jobs')"`,
])test('corporate authority holds unreviewed active '+event.split('=')[0]+' on '+page,()=>{
 const html=original(page).replace(/<body\b/,'<body '+event)
 assert.throws(()=>readCurrentAuthority(html,page===HOME?'home':'careers'),e=>e.failureKind==='parser_or_contract_error')
})
test('an actual inert HTML template does not activate its body event declaration',()=>{
 const html=original(HOME).replace('</head>',`<template><div onload="location.href='https://other.example/jobs'"></div></template></head>`)
 assert.equal(readCurrentAuthority(html,'home').declaredCareersURL,CAREERS)
})
for(const cap of ['maxJobs','maxPages'])test('source entry includes synchronous now before '+cap+' zero',async()=>{
 let reads=0
 await assert.rejects(runCurrentConfiguredBoard({[cap]:0,sourceTimeoutMs:10,now:()=>{burn(50);return fixture.startedAt},fetchImpl(){reads++;throw Error('Unexpected network')}}),e=>e.name==='TimeoutError')
 assert.equal(reads,0)
})
test('reader entry includes synchronous option getters in its absolute source deadline',()=>{
 let reads=0
 assert.throws(()=>createCurrentReader({get sourceTimeoutMs(){burn(50);return 10},fetchImpl(){reads++}},()=>true),e=>e.name==='TimeoutError')
 assert.equal(reads,0)
})
const denial=(url,status,cancel,counts)=>({url,status,redirected:false,headers:new Headers({'content-type':'text/html'}),body:{getReader(){counts.entities++;throw Error('Denied entity must not be read')},cancel(reason){counts.disposals++;counts.reason=reason;return cancel(reason)}}})
for(const status of [401,403,429,451])test('timely '+status+' survives synchronous cleanup-only deadline expiry at registered source entry',async()=>{
 const counts={reads:0,entities:0,disposals:0};let caught
 await assert.rejects(runCurrentConfiguredBoard({sourceTimeoutMs:100,requestIntervalMs:0,now:fixture.startedAt,fetchImpl(url){counts.reads++;return denial(url,status,()=>{burn(150);return Promise.resolve()},counts)}}),e=>{caught=e;return e.status===status&&e.httpStatus===status&&e.failureKind==='blocked_or_access_denied'})
 assert.equal(counts.reads,1);assert.equal(counts.entities,0);assert.equal(counts.disposals,1);assert.equal(counts.reason,caught)
 assert.deepEqual(caught.sourceAudit.nativeTransport.deniedOrigins,[new URL(HOME).origin]);assert.equal(caught.sourceAudit.nativeTransport.originalResponses[0].status,status);assert.equal(caught.sourceAudit.nativeTransport.originalResponses[0].bodyComplete,false)
})
for(const mode of ['throw','reject','pending'])test('known denial disposal '+mode+' preserves the exact admitted HTTP error without entity acquisition',async()=>{
 const counts={reads:0,entities:0,disposals:0},reader=createCurrentReader({sourceTimeoutMs:1000,requestIntervalMs:0,fetchImpl(url){counts.reads++;return denial(url,403,()=>{if(mode==='throw')throw Error('Disposal failed');if(mode==='reject')return Promise.reject(Error('Disposal failed'));return new Promise(()=>{})},counts)}},()=>true)
 try{let error;await assert.rejects(reader.read(HOME),e=>{error=e;return e.status===403&&e.abortRetries===true});assert.equal(counts.reason,error);assert.equal(counts.disposals,1);assert.equal(counts.entities,0)}finally{reader.close()}
})
test('truly late denied headers remain a timeout and are never admitted as an in-budget HTTP result',async()=>{
 const counts={reads:0,entities:0,disposals:0},reader=createCurrentReader({sourceTimeoutMs:10,requestIntervalMs:0,fetchImpl(url){counts.reads++;burn(50);return denial(url,403,()=>Promise.resolve(),counts)}},()=>true)
 try{await assert.rejects(reader.read(HOME),e=>e.name==='TimeoutError'&&e.status==null);assert.deepEqual(reader.stats().deniedOrigins,[]);assert.equal(counts.entities,0);assert.equal(counts.disposals,1)}finally{reader.close()}
})
test('truly late denied headers after the request deadline remain a timeout within a longer source lifetime',async()=>{
 const counts={reads:0,entities:0,disposals:0},reader=createCurrentReader({sourceTimeoutMs:1000,requestTimeoutMs:10,requestIntervalMs:0,fetchImpl(url){counts.reads++;burn(50);return denial(url,403,()=>Promise.resolve(),counts)}},()=>true)
 try{await assert.rejects(reader.read(HOME),e=>e.name==='TimeoutError'&&e.status==null);assert.deepEqual(reader.stats().deniedOrigins,[]);assert.equal(counts.entities,0);assert.equal(counts.disposals,1)}finally{reader.close()}
})
test('caller cancellation during denied-body disposal preserves the exact caller reason',async()=>{
 const reason=Error('Caller stopped current Swym'),controller=new AbortController(),counts={reads:0,entities:0,disposals:0}
 await assert.rejects(runCurrentConfiguredBoard({signal:controller.signal,now:fixture.startedAt,sourceTimeoutMs:100,requestIntervalMs:0,fetchImpl(url){counts.reads++;return denial(url,403,()=>{controller.abort(reason);burn(150);return Promise.resolve()},counts)}}),e=>e===reason)
 assert.equal(counts.reads,1);assert.equal(counts.entities,0);assert.equal(counts.disposals,1)
})
