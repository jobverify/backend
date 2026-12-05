import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run,CAREERS_URL} from './script.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
const packet=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-intake-20261129.json.gz',import.meta.url))))
const html=Buffer.from(packet.bodyBase64,'base64').toString('utf8')
test('genuine candidate form choices do not establish vacancies, job countries or zero inventory',async()=>{
 const calls=[]
 await assert.rejects(run({fetchText:async url=>{calls.push(url);return html}}),error=>{
  assert.equal(error.failureKind,'source_inventory_unavailable');assert.equal(error.lifecycleCleanupAllowed,false)
  const audit=error.nativeCollectionEvidence,raw=audit.sourceNativeRaw[0]
  assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null)
  assert.equal(audit.observedVacancyCount,0);assert.equal(raw.sourceNativeHtml,html)
  assert.equal(raw.country,null);assert.equal(raw.jobId,null);assert.equal(raw.fullRoleCriteria,null)
  assert.ok(raw.profileChoices.some(row=>row.label==='Mortgage Processor'))
  assert.ok(raw.applicantCountryChoices.some(row=>row.label==='India'))
  assert.equal(raw.declaredFormAction,'/careers/forms/apply-submit.php')
  assert.equal(audit.formActionURLRead,false);assert.equal(audit.applicationSubmissions,0)
  return true
 })
 assert.deepEqual(calls,[CAREERS_URL])
})
test('new active native vacancy data requires review rather than a generic-intake diagnosis',async()=>{
 const changed=html.replace('</head>','<script type="application/ld+json">{"@type":"JobPosting","title":"Engineer"}</script></head>')
 assert.notEqual(changed,html)
 await assert.rejects(run({fetchText:async()=>changed}),error=>error.failureKind!=='source_inventory_unavailable')
})
test('an inert copy cannot provide the current form identity',async()=>{
 await assert.rejects(run({fetchText:async()=>'<template>'+html+'</template>'}),error=>error.failureKind!=='source_inventory_unavailable')
})
test('a cancelled caller cannot start reading a public form',async()=>{
 const controller=new AbortController(),reason=Error('caller stopped');controller.abort(reason);let calls=0
 await assert.rejects(run({signal:controller.signal,fetchText:async()=>{calls++;return html}}),error=>error===reason)
 assert.equal(calls,0)
})
test('caller reason wins over a later supplied reader failure',async()=>{
 const controller=new AbortController(),reason=Error('caller stopped')
 await assert.rejects(run({signal:controller.signal,fetchText:async(url,options)=>{assert.equal(url,CAREERS_URL);assert.equal(options.signal,controller.signal);controller.abort(reason);throw Error('later reader')}}),error=>error===reason)
})
test('an uncancelled reader failure retains its identity',async()=>{
 const reason=Error('reader unavailable')
 await assert.rejects(run({fetchText:async()=>{throw reason}}),error=>error===reason)
})

test('a current active microdata vacancy publication requires review',async()=>{
 const changed=html.replace('</body>','<section itemscope itemtype="https://schema.org/JobPosting"><h2 itemprop="title">Mortgage Processor</h2></section></body>')
 assert.notEqual(changed,html)
 await assert.rejects(run({fetchText:async()=>changed}),error=>error.failureKind!=='source_inventory_unavailable'&&/native vacancy publication/.test(error.message))
})
test('a foreign case-insensitive canonical requires publisher review',async()=>{
 const changed=html.replace('</head>','<link rel="CANONICAL" href="https://foreign.invalid/careers"></head>')
 assert.notEqual(changed,html)
 await assert.rejects(run({fetchText:async()=>changed}),error=>error.failureKind!=='source_inventory_unavailable'&&/canonical/.test(error.message))
})
test('an exact configured canonical with mixed-case rel keeps the intake diagnosis',async()=>{
 const doc=readNativeDocument(html,{sourceRanges:true})
 const canonicals=doc.nodes(node=>node.tag==='link'&&(node.attrs.rel||'').split(/\s+/).some(value=>value.toLowerCase()==='canonical'))
 assert.equal(canonicals.length,1,'Genuine current document already contains one canonical')
 assert.equal(canonicals[0].attrs.href,CAREERS_URL)
 const node=canonicals[0]
 const changed=html.slice(0,node.sourceStart)+'<link rel="Canonical" href="'+CAREERS_URL+'">'+html.slice(node.sourceOpenEnd)
 assert.notEqual(changed,html)
 await assert.rejects(run({fetchText:async()=>changed}),error=>error.failureKind==='source_inventory_unavailable'&&error.nativeCollectionEvidence.currentNativePublicationVerified===true)
})
