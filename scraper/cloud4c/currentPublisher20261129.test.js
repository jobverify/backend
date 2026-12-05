import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run,CAREERS_URL} from './script.js'

const packet=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-publisher-20261129.json.gz',import.meta.url))))
const original=Buffer.from(packet.bodyBase64,'base64').toString('utf8')
const held=e=>e.failureKind==='source_inventory_unavailable'&&e.sourceScopeComplete===false&&e.lifecycleCleanupAllowed===false
test('whole current Cloud4C publisher exposes a held hiring invitation without stale ATS/form reads',async()=>{
 const requests=[]
 await assert.rejects(run({fetchText:async url=>{requests.push(url);assert.equal(url,CAREERS_URL);return original}}),error=>{
  assert.equal(held(error),true)
  const audit=error.nativeCollectionEvidence
  assert.equal(audit.recordKind,'hiring-signals');assert.equal(audit.observedRecordCount,1);assert.equal(audit.observedVacancyCount,0)
  assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null)
  assert.equal(audit.externalFormProgrammeQualified,false)
  assert.equal(audit.sourceNativeRaw[0].sourceNativeHtml,original)
  assert.equal(audit.sourceNativeRaw[0].country,null);assert.equal(audit.sourceNativeRaw[0].jobId,null)
  assert.deepEqual(audit.sourceNativeRaw[0].invitations.map(n=>n.declaredTarget),['#contact','#contact'])
  return true
 })
 assert.deepEqual(requests,[CAREERS_URL])
})
for(const [label,change]of [
 ['publisher identity',s=>s.replaceAll('Cloud4C Careers - Creating Transformation Stories Together','Another employer')],
 ['country-bearing marketing is not a role',s=>s.replace('Join Cloud4C, part of Capgemini','Join Another Employer in India')],
 ['native invitation target',s=>s.replace('href="#contact"','href="https://foreign.invalid/jobs"')],
 ['native form binding',s=>s.replace('mktoForm_2054','mktoForm_9999')],
 ['inert publication',s=>'<template>'+s+'</template>'],
 ['new native job publication',s=>s.replace('</head>','<script type="application/ld+json">{"@type":"JobPosting","title":"Engineer","jobLocation":{"address":{"addressCountry":"IN"}}}</script></head>')],
 ['conflicting publisher title',s=>s.replace('</head>','<title>Another employer</title></head>')],
 ['new recruiting declaration',s=>s.replace('</body>','<a href="https://foreign.invalid/jobs">Open vacancies</a></body>')],
 ['uppercase canonical contradiction',s=>s.replace('</head>','<link rel="CANONICAL" href="https://foreign.invalid/careers"></head>')],
 ['mixed canonical token contradiction',s=>s.replace('</head>','<link rel="alternate CaNoNiCaL" href="https://foreign.invalid/careers"></head>')],
])test('current '+label+' cannot borrow the reviewed intake diagnosis',async()=>{
 const changed=change(original);assert.notEqual(changed,original)
 await assert.rejects(run({fetchText:async url=>{assert.equal(url,CAREERS_URL);return changed}}),error=>!held(error))
})
test('pre-cancelled callers cannot start publisher reads',async()=>{
 const controller=new AbortController(),reason=Error('stop caller');controller.abort(reason);let calls=0
 await assert.rejects(run({signal:controller.signal,fetchText:async()=>{calls++;return original}}),e=>e===reason)
 assert.equal(calls,0)
})
test('caller cancellation wins after a supplied reader rejects',async()=>{
 const controller=new AbortController(),reason=Error('stop caller');let calls=0
 await assert.rejects(run({signal:controller.signal,fetchText:async(url,options)=>{calls++;assert.equal(options.signal,controller.signal);controller.abort(reason);throw Error('later reader error')}}),e=>e===reason)
 assert.equal(calls,1)
})
test('an uncancelled original reader failure retains its identity',async()=>{
 const reason=Error('source reader failed');let calls=0
 await assert.rejects(run({fetchText:async()=>{calls++;throw reason}}),e=>e===reason)
 assert.equal(calls,1)
})
test('a case-insensitive canonical token retains the exact valid publisher URL',async()=>{
 assert.equal((original.match(/rel="canonical"/g)??[]).length,1)
 const html=original.replace('rel="canonical"','rel="CANONICAL"')
 assert.notEqual(html,original)
 await assert.rejects(run({fetchText:async()=>html}),held)
})
