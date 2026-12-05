import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync}from 'node:zlib'
import test from 'node:test'
import {run,CAREERS_URL}from './script.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-native-20261129.json.gz',import.meta.url))))
const listingURL='https://ciinfotech.net/apply-at-ci-infotech/'
const roleURL='https://ciinfotech.net/jobs/hiring-for-corporate-enterprise-sales-manager/'
const clientURL='https://ciinfotech.net/wp-content/cache/wpo-minify/1795757489/assets/wpo-minify-footer-jobwp-front1792646789.min.js'
const fresh=()=>fixture.packets.map(p=>({...p,body:Buffer.from(p.bodyBase64,'base64').toString()}))
const held=e=>e?.code==='CI_INFOTECH_NATIVE_INVENTORY_UNAVAILABLE'&&e.failureKind==='source_inventory_unavailable'
  &&e.sourceScopeComplete===false&&e.sourceListingComplete===false&&e.lifecycleCleanupAllowed===false
  &&e.companyIndiaTotal===null&&e.companyGlobalTotal===null
const modelFrom=html=>JSON.parse(html.match(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/i)[1])
const originalModel=modelFrom(fresh().find(p=>p.url===roleURL).body)
const mutateModel=(rows,change)=>{
  const row=rows.find(p=>p.url===roleURL),model=modelFrom(row.body);change(model)
  row.body=row.body.replace(/(<script\s+type="application\/ld\+json">)[\s\S]*?(<\/script>)/i,(_,a,b)=>a+JSON.stringify(model)+b)
}
const replay=async(change=()=>{},options={})=>{
  const rows=fresh();change(rows);const calls=[];let texts=0,cancels=0
  const fetchImpl=async(url,init={})=>{
    calls.push({url:String(url),redirect:init.redirect,credentials:init.credentials})
    const row=rows.find(p=>p.url===String(url));assert.ok(row,'Undeclared source request '+url)
    if(options.response)return options.response(row,init)
    const response=new Response(row.body,{status:row.status,headers:{'content-type':row.contentType||'text/html'}})
    Object.defineProperty(response,'url',{value:row.finalUrl})
    const text=response.text.bind(response),cancel=response.body.cancel.bind(response.body)
    response.text=()=>{texts++;return text()};response.body.cancel=(...args)=>{cancels++;return cancel(...args)}
    return response
  }
  const saved=globalThis.fetch;globalThis.fetch=fetchImpl;let error,value
  try{value=await run({fetchImpl,...options.runOptions})}catch(e){error=e}finally{globalThis.fetch=saved}
  return{error,value,calls,texts,cancels,rows}
}
const observation=e=>e.nativeCollectionEvidence.sourceNativeRaw.find(r=>r.nativeJobPosting)
const qualificationHeld=record=>{
  for(const key of ['country','canonicalCountry','canonicalCity','legalHiringEmployer','jobId','applyUrl','applicationUrl'])assert.equal(record[key],null,key)
  assert.equal(record.sourceCountryUnresolved,true);assert.equal(record.sourceEmployerUnresolved,true)
  assert.equal(record.lifecycleCleanupAllowed,false)
}

test('genuine current declared five-response graph yields a native observer hold with configured404 separate',async()=>{
  const result=await replay();assert.equal(result.value,undefined);assert.equal(held(result.error),true)
  assert.deepEqual(result.calls.map(c=>c.url),[CAREERS_URL,'https://ciinfotech.net/',listingURL,clientURL,roleURL])
  assert.ok(result.calls.every(c=>c.redirect==='manual'&&c.credentials==='omit'))
  const audit=result.error.nativeCollectionEvidence
  assert.equal(audit.configuredEntryHttp.status,404);assert.equal(audit.configuredEntryHttp.requestedUrl,CAREERS_URL)
  assert.equal(audit.retainedResponses.length,5);assert.equal(audit.observedNativeRoleCount,1)
  assert.equal(audit.currentNativePublicationVerified,true);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null)
})

test('whole native12002 JSON-LD, original criteria, dates, employer and rawDelhi survive without canonical admission',async()=>{
  const{error}=await replay();assert.equal(held(error),true);const record=observation(error);qualificationHeld(record)
  assert.deepEqual(record.nativeJobPosting,originalModel)
  assert.equal(record.nativeJobId,'jobwp-12002');assert.equal(record.nativeLocationRaw[0].address.addressLocality,'Delhi')
  assert.equal(record.nativeHiringOrganization.name,'C I INfo Tech')
  assert.equal(record.nativeDatePosted,'2026-07-23');assert.equal(record.nativeValidThrough,'2027-11-30T00:00:00+00:00')
  assert.equal(record.fullRoleCriteria,originalModel.description);assert.ok(record.nativeRoleCriteriaText.length>5000)
  assert.match(record.nativeRoleCriteriaHTML,/Business Development/);assert.equal(record.nativeIdentityBound,true)
})

test('changed native identifiers retain the whole role audit under a typed identity hold',async()=>{
  const{error}=await replay(rows=>mutateModel(rows,m=>{m.identifier.value='jobwp-99999'}))
  assert.equal(held(error),true);const record=observation(error);qualificationHeld(record)
  assert.equal(record.nativeJobPosting.identifier.value,'jobwp-99999');assert.equal(record.nativeIdentityBound,false)
  assert.ok(record.identityFailures.length);assert.equal(error.nativeCollectionEvidence.currentNativePublicationVerified,false)
})

test('an unreviewed country field cannot promote a native observation to an India vacancy',async()=>{
  const{error}=await replay(rows=>mutateModel(rows,m=>{m.jobLocation[0].address.addressCountry='India'}))
  assert.equal(held(error),true);const record=observation(error);qualificationHeld(record)
  assert.equal(record.nativeJobPosting.jobLocation[0].address.addressCountry,'India')
})

test('changed hiring organization is preserved literally with no employer alias relaxation',async()=>{
  const{error}=await replay(rows=>mutateModel(rows,m=>{m.hiringOrganization.name='Another Employer'}))
  assert.equal(held(error),true);const record=observation(error);qualificationHeld(record)
  assert.equal(record.nativeHiringOrganization.name,'Another Employer');assert.equal(record.nativeIdentityBound,false)
})

test('a foreign configured-page handoff stops before the homepage or listing',async()=>{
  const result=await replay(rows=>{rows[0].body=rows[0].body.replaceAll(listingURL,'https://foreign.invalid/jobs')})
  assert.equal(held(result.error),true);assert.deepEqual(result.calls.map(c=>c.url),[CAREERS_URL])
})

test('an inert current publisher cannot lend its visible title or recruitment handoff',async()=>{
  const result=await replay(rows=>{rows[0].body='<template>'+rows[0].body+'</template>'})
  assert.equal(held(result.error),true);assert.equal(result.calls.length,1)
})

test('a changed whole native client is recorded data and never executable authority',async()=>{
  delete globalThis.__ciPublisherExecuted
  const result=await replay(rows=>{rows.find(p=>p.url===clientURL).body+='\nglobalThis.__ciPublisherExecuted=true'})
  assert.equal(held(result.error),true);assert.equal(globalThis.__ciPublisherExecuted,undefined)
  assert.ok(!result.calls.some(c=>c.url===roleURL));assert.match(result.error.message,/client/i)
})

test('unmatched listing totals cannot certify an inventory or start role reads',async()=>{
  const result=await replay(rows=>{const row=rows.find(p=>p.url===listingURL);const before=row.body;row.body=row.body.replace('1&nbsp;Jobs Found','2&nbsp;Jobs Found');assert.ok(row.body!==before,'Current count mutation must change the exact native total')})
  assert.equal(held(result.error),true);assert.ok(!result.calls.some(c=>c.url===roleURL))
})

test('a maintenance homepage after the original404 stays unavailable and cannot become zero',async()=>{
  const result=await replay(rows=>{rows.find(p=>p.url==='https://ciinfotech.net/').body='<h1>We are updating our website.</h1>'})
  assert.equal(held(result.error),true);assert.equal(result.value,undefined)
  assert.deepEqual(result.calls.map(c=>c.url),[CAREERS_URL,'https://ciinfotech.net/'])
})

test('native403 precedes foreign finalURL and rejecting body cleanup without another request',async()=>{
  let reads=0,cancels=0
  const result=await replay(()=>{},{response:row=>({status:403,url:'https://foreign.invalid/',headers:new Headers(),
    text:async()=>{reads++;throw Error('unread denial')},body:{cancel:async()=>{cancels++;throw Error('local cleanup')}}})})
  assert.equal(result.error.status,403);assert.equal(result.error.requestedUrl,CAREERS_URL)
  assert.equal(result.error.lifecycleCleanupAllowed,false);assert.equal(result.calls.length,1);assert.equal(reads,0);assert.equal(cancels,1)
})

test('bad native dates retain full raw criteria in a typed identity hold',async()=>{
  const{error}=await replay(rows=>mutateModel(rows,m=>{m.datePosted='2026-02-30'}))
  assert.equal(held(error),true);const record=observation(error);qualificationHeld(record)
  assert.equal(record.nativeDatePosted,'2026-02-30');assert.equal(record.fullRoleCriteria,originalModel.description);assert.equal(record.nativeIdentityBound,false)
})

test('caller cancellation during refused cleanup retains its opaque reason',async()=>{
  const active=new AbortController(),reason=Object.freeze(Object.create(null));let cancels=0
  const result=await replay(()=>{},{runOptions:{signal:active.signal},response:row=>({status:403,url:row.url,headers:new Headers(),body:{cancel(){cancels++;active.abort(reason);throw Error('later cleanup')}}})})
  assert.equal(result.error,reason);assert.equal(cancels,1)
})

test('one aggregate deadline bounds native body stalls without claiming empty inventory',async()=>{
  const result=await replay(()=>{},{runOptions:{timeoutMs:10},response:row=>({status:404,url:row.url,headers:new Headers(),text:()=>new Promise(()=>{})})})
  assert.equal(held(result.error),true);assert.match(result.error.message,/deadline/i);assert.equal(result.value,undefined)
})

test('retained current HTML obscures exact issued state while preserving public literals and native criteria',async()=>{
  const{error}=await replay(rows=>{
    const row=rows.find(p=>p.url===roleURL)
    row.body=row.body.replace('value="<redacted-issued-token>"','value="synthetic-anonymous-application-state"')
    row.body=row.body.replace('</body>','<script>var publicProgramme={token:"public-site-identifier"}</script></body>')
  })
  assert.equal(held(error),true);const audit=error.nativeCollectionEvidence
  assert.ok(audit.retainedResponses.every(r=>!r.body.includes('synthetic-anonymous-application-state')))
  assert.ok(audit.retainedResponses.some(r=>r.body.includes('public-site-identifier')))
  assert.equal(observation(error).fullRoleCriteria,originalModel.description)
})
