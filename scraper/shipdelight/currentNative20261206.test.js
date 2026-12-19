import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(await readFile(new URL('./fixtures/current-native-20261206.json.gz',import.meta.url))))
const PAGE='https://shipdelight.com/career',CLIENT='https://shipdelight.com/_next/static/chunks/app/career/page-1a5c3a998a8b992e.js'
const packets=new Map(fixture.packets.map(p=>[p.url,p]))
function transport(change=body=>body){
 const calls=[],fetchImpl=async(url,options={})=>{
  assert.equal(options.method||'GET','GET');assert.ok(packets.has(url),'undeclared request '+url);calls.push(url)
  const value=change(packets.get(url).body,url,calls.filter(x=>x===url).length),response=new Response(typeof value==='string'?value:value.body,{status:typeof value==='string'?200:value.status})
  Object.defineProperty(response,'url',{value:url});return response
 };return {calls,fetchImpl}
}
async function invoke(io,options={}){const old=globalThis.fetch;globalThis.fetch=io.fetchImpl;try{return await run({fetchImpl:io.fetchImpl,sourceTimeoutMs:5000,...options})}finally{globalThis.fetch=old}}

test('active current empty content and its unconditional renderer prove a complete public empty inventory',async()=>{
 const io=transport(),jobs=await invoke(io)
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs)?.status,'verified-empty')
 assert.equal(sourceLifecycleCleanupForbidden(jobs),false);assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,true)
 assert.deepEqual(io.calls,[PAGE,CLIENT,PAGE])
})

for(const [label,change] of [
 ['hidden empty message',body=>body.replace('<h4>No open position available!</h4>','<h4 hidden>No open position available!</h4>')],
 ['template-only empty message',body=>body.replace('<h4>No open position available!</h4>','<template><h4>No open position available!</h4></template>')],
 ['missing empty message',body=>body.replace('<h4>No open position available!</h4>','<h4>Loading roles</h4>')],
 ['additional opening content',body=>body.replace('<h4>No open position available!</h4>','<h4>No open position available!</h4><h3>Software Engineer, India</h3>')],
 ['filtered empty state',body=>body.replace('<h4>No open position available!</h4>','<select><option>Engineering</option></select><h4>No open position available!</h4>')],
 ['active native JobPosting',body=>body.replace('</body>','<script type="application/ld+json">{"@type":"JobPosting","title":"Engineer","jobLocation":"India"}</script></body>')],
 ['new recruitment handoff',body=>body.replace('</body>','<a href="https://jobs.lever.co/shipdelight">Explore jobs</a></body>')],
 ['embedded job board',body=>body.replace('</main>','<iframe src="https://jobs.example/shipdelight"></iframe></main>')],
 ['inline job frame',body=>body.replace('</main>','<iframe srcdoc="&lt;h1&gt;Engineer&lt;/h1&gt;"></iframe></main>')],
 ['button recruitment navigation',body=>body.replace('</body>','<button onclick="window.open(\'https://jobs.example/shipdelight\', \'_blank\')">Explore jobs</button></body>')],
 ['missing active renderer',body=>body.replace('src="'+new URL(CLIENT).pathname+'"','hidden src="'+new URL(CLIENT).pathname+'"')],
 ['wrong employer heading',body=>body.replace('Unleash Your Career With ShipDelight','Unleash Your Career With Another Employer')],
])test(label+' prevents a qualified empty inventory',async()=>{
 const io=transport((body,url)=>url===PAGE?change(body):body)
 await assert.rejects(invoke(io),/Shipdelight current public inventory/);assert.deepEqual(io.calls,[PAGE])
})

test('changed careers renderer fails before closing verification',async()=>{
 const io=transport((body,url)=>url===CLIENT?body+'\n// current jobs load here':body)
 await assert.rejects(invoke(io),/renderer/);assert.deepEqual(io.calls,[PAGE,CLIENT])
})

test('an inert frame cannot supply a new active recruitment handoff',async()=>{
 const io=transport((body,url)=>url===PAGE?body.replace('</body>','<div hidden><iframe src="https://jobs.example/old-board"></iframe></div></body>'):body),jobs=await invoke(io)
 assert.equal(readInventoryEvidence(jobs)?.status,'verified-empty')
})

test('JSON-decoded structured JobPosting type contradicts the empty assertion',async()=>{
 const io=transport((body,url)=>url===PAGE?body.replace('</body>','<script type="application/ld+json">{"@type":["Thing","Job\\u0050osting"],"title":"Engineer"}</script></body>'):body)
 await assert.rejects(invoke(io),/JobPosting/)
})

test('an unrelated structured metadata mention is not a published JobPosting',async()=>{
 const io=transport((body,url)=>url===PAGE?body.replace('</body>','<script type="application/ld+json">{"@type":"WebPage","description":"JobPosting documentation"}</script></body>'):body),jobs=await invoke(io)
 assert.equal(readInventoryEvidence(jobs)?.status,'verified-empty')
})

test('a vacancy appearing on the closing page prevents empty recovery',async()=>{
 const io=transport((body,url,count)=>url===PAGE&&count===2?body.replace('<h4>No open position available!</h4>','<a href="/career/engineer">Engineer</a>'):body)
 await assert.rejects(invoke(io),/openings|empty/);assert.deepEqual(io.calls,[PAGE,CLIENT,PAGE])
})

for(const status of [403,429])test('renderer '+status+' stops before any later read',async()=>{
 const io=transport((body,url)=>url===CLIENT?{body:'Denied',status}:body)
 await assert.rejects(invoke(io),error=>error.status===status&&error.abortRetries===true);assert.deepEqual(io.calls,[PAGE,CLIENT])
})

test('cancellation and request bounds remain enforced',async()=>{
 const io=transport(),controller=new AbortController();controller.abort()
 await assert.rejects(invoke(io,{signal:controller.signal}),/abort/i);assert.deepEqual(io.calls,[])
 const limited=transport();await assert.rejects(invoke(limited,{maxRequests:1}),/request bound/);assert.deepEqual(limited.calls,[PAGE])
})
