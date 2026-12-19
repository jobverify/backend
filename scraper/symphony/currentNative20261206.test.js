import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(await readFile(new URL('./fixtures/current-native-20261206.json.gz',import.meta.url))))
const PAGE='https://symphonylimited.com/careers/current-openings/',HI='https://symphonylimited.com/hi/careers-hi/current-openings-hi/'
const packets=new Map(fixture.packets.map(p=>[p.url,p]))
const CLIENTS=fixture.packets.filter(p=>/\/(?:rb-js|custom|loadmore)\.js(?:\?|$)/.test(p.url)).map(p=>p.url)
function transport(change=body=>body){
 const calls=[],fetchImpl=async(url,options={})=>{
  assert.equal(options.method||'GET','GET');assert.ok(packets.has(url),'undeclared request '+url);calls.push(url)
  const value=change(packets.get(url).body,url,calls.filter(x=>x===url).length),response=new Response(typeof value==='string'?value:value.body,{status:typeof value==='string'?200:value.status})
  Object.defineProperty(response,'url',{value:url});return response
 };return {calls,fetchImpl}
}
async function invoke(io,options={}){const old=globalThis.fetch;globalThis.fetch=io.fetchImpl;try{return await run({fetchImpl:io.fetchImpl,sourceTimeoutMs:5000,...options})}finally{globalThis.fetch=old}}

test('current English and declared Hindi openings pages explicitly prove no public vacancies',async()=>{
 const io=transport(),jobs=await invoke(io)
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs)?.status,'verified-empty')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false);assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,true)
 assert.deepEqual(io.calls,[PAGE,...CLIENTS.slice(0,3),HI,...CLIENTS.slice(3),PAGE,HI])
})

for(const [label,change] of [
 ['hidden empty message',body=>body.replace('class="white-font" style="text-align: center;"','hidden class="white-font" style="text-align: center;"')],
 ['template-only empty message',body=>body.replace('There are no current openings. Please check this space later.','<template>There are no current openings. Please check this space later.</template>')],
 ['additional native role',body=>body.replace('There are no current openings. Please check this space later.','There are no current openings. Please check this space later. Software Engineer, India')],
 ['filtered message',body=>body.replace('There are no current openings. Please check this space later.','<select><option>India</option></select>There are no current openings. Please check this space later.')],
 ['new role handoff',body=>body.replace('</body>','<a href="https://symphonylimited.com/careers/new-openings/">Other jobs</a></body>')],
 ['new embedded board',body=>body.replace('</body>','<iframe src="https://jobs.example/symphony"></iframe></body>')],
 ['new inline job frame',body=>body.replace('</body>','<iframe srcdoc="&lt;h1&gt;Engineer&lt;/h1&gt;"></iframe></body>')],
 ['button recruitment navigation',body=>body.replace('</body>','<button onclick="window.open(\'https://jobs.example/symphony\', \'_blank\')">Explore jobs</button></body>')],
 ['published native JobPosting',body=>body.replace('</body>','<script type="application/ld+json">{"@type":"JobPosting","title":"Engineer"}</script></body>')],
 ['wrong canonical',body=>body.replace('rel="canonical" href="'+PAGE+'"','rel="canonical" href="https://other.example/careers/"')],
 ['undeclared Hindi page',body=>body.replace('href="'+HI+'" hreflang="hi"','href="https://other.example/careers/" hreflang="hi"')],
 ['hidden custom controller',body=>body.replace('id="custom-js-js"','hidden id="custom-js-js"')],
])test(label+' invalidates current scope before client/native reads',async()=>{
 const io=transport((body,url)=>url===PAGE?change(body):body)
 await assert.rejects(invoke(io),/Symphony current public inventory/);assert.deepEqual(io.calls,[PAGE])
})

test('Hindi vacancies contradict English empty content',async()=>{
 const io=transport((body,url)=>url===HI?body.replace('अभी कोई रिक्तियां नहीं हैं। कृपया बाद में फिर से देखें।','इंजीनियर पद उपलब्ध हैं।'):body)
 await assert.rejects(invoke(io),/openings content/);assert.deepEqual(io.calls,[PAGE,...CLIENTS.slice(0,3),HI])
})

test('changed declared controller content cannot qualify the static empty page',async()=>{
 const io=transport((body,url)=>url===CLIENTS[1]?body+'\n// new job loader':body)
 await assert.rejects(invoke(io),/controller/);assert.deepEqual(io.calls,[PAGE,...CLIENTS.slice(0,2)])
})

test('JSON-decoded structured JobPosting type contradicts the empty assertion',async()=>{
 const io=transport((body,url)=>url===PAGE?body.replace('</body>','<script type="application/ld+json">{"@type":["Thing","Job\\u0050osting"],"title":"Engineer"}</script></body>'):body)
 await assert.rejects(invoke(io),/JobPosting/)
})

test('an unrelated structured metadata mention is not a published JobPosting',async()=>{
 const io=transport((body,url)=>url===PAGE?body.replace('</body>','<script type="application/ld+json">{"@type":"WebPage","description":"JobPosting documentation"}</script></body>'):body),jobs=await invoke(io)
 assert.equal(readInventoryEvidence(jobs)?.status,'verified-empty')
})

test('each Hindi controller version is read and checked independently',async()=>{
 const io=transport((body,url)=>url===CLIENTS[3]?body+'\n// translated jobs loader':body)
 await assert.rejects(invoke(io),/controller/);assert.deepEqual(io.calls,[PAGE,...CLIENTS.slice(0,3),HI,CLIENTS[3]])
})

test('changed closing page content prevents lifecycle cleanup',async()=>{
 const io=transport((body,url,count)=>url===PAGE&&count===2?body.replace('There are no current openings. Please check this space later.','We are hiring engineers in India.'):body)
 await assert.rejects(invoke(io),/openings content/);assert.equal(io.calls.at(-1),PAGE);assert.equal(io.calls.filter(x=>x===HI).length,1)
})

for(const status of [403,429])test('Hindi '+status+' stops before its clients or closing pages',async()=>{
 const io=transport((body,url)=>url===HI?{body:'Denied',status}:body)
 await assert.rejects(invoke(io),error=>error.status===status&&error.abortRetries===true);assert.deepEqual(io.calls,[PAGE,...CLIENTS.slice(0,3),HI])
})

test('cancellation and request bounds stop further reads',async()=>{
 const io=transport(),controller=new AbortController();controller.abort()
 await assert.rejects(invoke(io,{signal:controller.signal}),/abort/i);assert.deepEqual(io.calls,[])
 const limited=transport();await assert.rejects(invoke(limited,{maxRequests:1}),/request bound/);assert.deepEqual(limited.calls,[PAGE])
})
