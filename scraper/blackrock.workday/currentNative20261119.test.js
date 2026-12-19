import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {parseCurrentIndex,parseCurrentRole,runCurrentNative} from './currentNative20261119.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-native-20261119.json.gz',import.meta.url))))
const pages=new Map(fixture.records.map(r=>[r.requestedUrl,r]))
const body=url=>Buffer.from(pages.get(url).bodyBase64,'base64').toString()
const listings=()=>parseCurrentIndex(body(fixture.indexURL))
const india=()=>listings().find(r=>r.sourceUrl.includes('/gurgaon/'))
const mutate=(html,change)=>html.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/,(_,a,s,b)=>{const m=JSON.parse(s);change(m);return a+JSON.stringify(m)+b})
const response=(url,html=body(url),status=200)=>{const r=new Response(html,{status,headers:pages.get(url).headers});Object.defineProperty(r,'url',{value:url});return r}
const current=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-20261206.json.gz',import.meta.url))))
const currentBody=url=>Buffer.from(current.responses.find(p=>p.url===url).rawBodyBase64,'base64').toString()
const currentReplay=(change=()=>{})=>{
 const queues=new Map(),calls=new Map()
 for(const p of current.responses){if(!queues.has(p.url))queues.set(p.url,[]);queues.get(p.url).push(p)}
 return{now:current.capturedAt,requestIntervalMs:0,fetchImpl:async url=>{
  const packet=queues.get(url)?.shift();assert.ok(packet,'Missing current original receipt '+url)
  const n=(calls.get(url)??0)+1;calls.set(url,n)
  const p={...packet,body:Buffer.from(packet.rawBodyBase64,'base64').toString()};change(p,n)
  return Object.defineProperty(new Response(p.body,{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
 }}
}
test('BlackRock native first page retains ten own identities and three typed India vacancies',()=>{
 const rows=listings();assert.equal(rows.length,10)
 const facts=rows.map(r=>parseCurrentRole(body(r.sourceUrl),r,fixture.observedAt))
 assert.equal(facts.filter(r=>r.country==='India').length,3)
 for(const row of facts.filter(r=>r.country==='India')){assert.equal(row.nativeEmployerDisplayName,'BlackRock');assert.match(row.applyUrl,/blackrock\.wd1\.myworkdayjobs\.com/);assert.equal(row.sourceScopeComplete,false)}
})
test('BlackRock foreign employer, country contradiction, wrong application ID and expired role stay held',()=>{
 const row=india(),html=body(row.sourceUrl)
 for(const change of [m=>{m.hiringOrganization.name='Other'},m=>{m.jobLocation.push({'@type':'Place',address:{addressCountry:'Canada'}})},m=>{m.validThrough='2020-01-01'},m=>{m.status='Closed'}])assert.throws(()=>parseCurrentRole(mutate(html,change),row,fixture.observedAt))
 assert.throws(()=>parseCurrentRole(html.replaceAll('_R267053/apply','_R000001/apply'),row,fixture.observedAt))
})
test('BlackRock basic current identities survive missing descriptions only as explicit partial records',()=>{
 const row=india(),fact=parseCurrentRole(mutate(body(row.sourceUrl),m=>{m.description=''}),row,fixture.observedAt)
 assert.equal(fact.country,'India');assert.equal(fact.sourceDetailComplete,false);assert.equal(fact.sourceDescription,null)
})
test('BlackRock current declared India GET replay covers all39 roles and qualifies the reconciled public inventory',async()=>{
 const jobs=await runCurrentNative(currentReplay())
 assert.equal(jobs.length,39);assert.equal(readInventoryEvidence(jobs).listingComplete,true);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,39)
 assert.equal(assessSoftFailureAcquisition({source:'blackrock',companyName:'BlackRock',adapter:'script',countryFilter:'India'},jobs).runnerOutcome.success,true)
})
test('BlackRock changed closing role and closing HTTP503 cannot report a stable publication',async()=>{
 const role=current.audit.listings[0].sourceUrl
 for(const status of [200,503])await assert.rejects(runCurrentNative(currentReplay((p,n)=>{if(p.url===role&&n===2){p.status=status;p.body=mutate(p.body,m=>{m.description+='<p>Changed closing criteria</p>'})}})),/closing|503/i)
})
test('BlackRock preserves opaque caller cancellation before and during original headers',async()=>{
 const c=new AbortController(),reason={source:'blackrock'};c.abort(reason)
 await assert.rejects(runCurrentNative({signal:c.signal}),e=>e===reason)
 const p=new AbortController(),task=runCurrentNative({signal:p.signal,fetchImpl:()=>new Promise(()=>{})});setTimeout(()=>p.abort(reason),10);await assert.rejects(task,e=>e===reason)
})
test('BlackRock authored custom start/end facets retain date ambiguity without rewriting own publication',()=>{
 const row=india(),fact=parseCurrentRole(body(row.sourceUrl),row,fixture.observedAt)
 assert.equal(fact.postingDate,'2026-11-19');assert.equal(fact.sourceNativePublicationDateConflict,true)
 assert.equal(fact.sourceNativeCustomDateFacets.length,2)
 assert.ok(fact.sourceNativeCustomDateFacets.every(r=>r.original&&r.semanticsUnresolved===true))
})
test('BlackRock clearly past custom end facets hold the affected native role',async()=>{
 const row=india(),expired=body(row.sourceUrl).replaceAll('Posting_End_Date-31-12-2026','Posting_End_Date-01-01-2020')
 assert.throws(()=>parseCurrentRole(expired,row,fixture.observedAt))
 const currentRow=current.audit.listings.find(r=>/Posting_End_Date-\d{2}-\d{2}-\d{4}/.test(currentBody(r.sourceUrl)));assert.ok(currentRow)
 const jobs=await runCurrentNative(currentReplay(p=>{if(p.url===currentRow.sourceUrl)p.body=p.body.replaceAll(/Posting_End_Date-\d{2}-\d{2}-\d{4}/g,'Posting_End_Date-01-01-2020')}))
 assert.equal(jobs.length,38);assert.ok(jobs.every(j=>j.sourceUrl!==currentRow.sourceUrl));assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(jobs.nativeCollectionEvidence.heldNativeRows.length,1)
})
