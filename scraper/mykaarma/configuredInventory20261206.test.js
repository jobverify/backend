import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {C,E,corporate,listing,mergeListings,role} from './nativeContract20261107.js'
import {runMyKaarmaNative} from './nativeReader20261107.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const current=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/deployment-20261206/current-originals.json.gz',import.meta.url))))
const body=url=>Buffer.from(current.runtimeResponses.find(r=>r.url===url).bodyBase64,'base64').toString()
const list=mergeListings([listing(body(E)),listing(body(E+'&page=1'),1)]),heldId='89f22afd-ec26-48b8-90d9-36f9f3f44d54',held=list.groups.find(g=>g.identity.id===heldId)
test('MyKaarma current Data Analyst authored title whitespace does not hide its complete native criteria',()=>{
 const parsed=role(body(held.identity.url),held,'role','2026-12-06T00:00:00.000Z')
 assert.equal(parsed.j.name,' Data Analyst   ');assert.equal(parsed.issues.length,0,parsed.issues.join(';'))
 assert.ok(parsed.text.length>5000)
})
test('MyKaarma still holds extra authored role text outside the full native description',()=>{
 const parsed=role(body(held.identity.url).replace('</body>','<p>Additional mandatory qualification outside native description.</p></body>'),held,'role','2026-12-06T00:00:00.000Z')
 assert.ok(parsed.issues.includes('unreviewed-authored-role-body-text'))
})
for(const[name,html]of[
 ['anchor','<a href="https://other.example/jobs">Additional openings</a>'],
 ['application link','<a href="https://other.example/form">Apply now</a>'],
 ['onclick','<button onclick="location.href=\'https://other.example/jobs\'">More jobs</button>'],
 ['iframe','<iframe src="https://other.example/jobs"></iframe>'],
 ['video frame event','<iframe src="https://player.vimeo.com/video/1077602858?background=1" title="Hero Media" onload="location.href=\'https://other.example/jobs\'"></iframe>'],
 ['srcdoc','<iframe srcdoc="&lt;a href=&quot;https://other.example/jobs&quot;&gt;More jobs&lt;/a&gt;"></iframe>'],
])test('MyKaarma rejects additional corporate recruiting '+name,()=>assert.throws(()=>corporate(body(C).replace('</body>',html+'</body>')),/handoff|scope|recruit/i))
test('MyKaarma rejects an additional recruiting channel on its complete native listing',()=>{
 assert.throws(()=>listing(body(E).replace('</body>','<a href="https://other.example/jobs">More openings</a></body>')),/handoff|scope|recruit/i)
})
test('MyKaarma ignores inert template links while retaining the reviewed current corporate handoff',()=>{
 assert.equal(corporate(body(C).replace('</body>','<template><a href="https://other.example/jobs">Old template</a></template></body>')).tenant,'mykaarma')
})

const root=new URL('./test-data/deployment-20261113/',import.meta.url),manifest=JSON.parse(readFileSync(new URL('reader-manifest.json',root),'utf8'))
const originals=new Map(manifest.map(r=>[r.url,{...r,body:gunzipSync(readFileSync(new URL(r.fixture,root))).toString()}]))
async function historicalReplay(change=p=>p){
 const calls=[],visits=new Map()
 const jobs=await runMyKaarmaNative({now:'2026-11-13T12:00:00.000Z',fetchImpl:async(url,init)=>{
  const p=originals.get(url);assert.ok(p,'Only retained historical public originals');calls.push(url)
  const occurrence=(visits.get(url)??0)+1;visits.set(url,occurrence)
  const value=change({...p,url,occurrence});assert.equal(init.method,'GET');assert.equal(init.redirect,'manual')
  return Object.defineProperty(new Response(value.body,{status:200,headers:{'content-type':value.type}}),'url',{value:url})
 }})
 return{jobs,calls}
}
test('MyKaarma complete retained public census qualifies source scope while company-wide totals remain unknown',async()=>{
 const{jobs}=await historicalReplay(),audit=jobs.nativeCollectionEvidence,evidence=readInventoryEvidence(jobs)
 assert.equal(jobs.length,7);assert.equal(evidence.listingComplete,true);assert.equal(evidence.reportedTotal,16)
 assert.equal(evidence.indiaFacetCount,7);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(audit.sourceScopeComplete,true);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null)
 assert.ok(jobs.every(j=>j.sourceDetailComplete&&j.sourceListingComplete&&j.sourceScopeComplete&&j.nativeRoleClosingReconciled))
})
test('MyKaarma final complete native pages follow closing role and corporate reads',async()=>{
 const{calls}=await historicalReplay();assert.deepEqual(calls.slice(-2),[E,E+'&page=1'])
})
test('MyKaarma unknown country retains a concrete configured inventory hold',async()=>{
 const{jobs}=await historicalReplay(p=>p.url.startsWith(E)?{...p,body:p.body.replaceAll('"country":"India"','"country":"Unknown"')}:p)
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(jobs.nativeCollectionEvidence.sourceScopeComplete,false)
 assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.ok(jobs.nativeCollectionEvidence.observations.some(o=>o.qualificationIssues.includes('unqualified-or-contradictory-country')))
})
