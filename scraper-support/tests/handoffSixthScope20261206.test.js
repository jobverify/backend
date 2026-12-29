import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import * as lumber from '../../scraper/lumber/currentInventory20261206.js'
import * as encompass from '../../scraper/encompass/currentFeed20261206.js'

const fixture=source=>JSON.parse(gunzipSync(fs.readFileSync(new URL(`../../scraper/${source}/test-data/current-complete-20261206.json.gz`,import.meta.url))))
const data={lumber:fixture('lumber'),encompass:fixture('encompass')}
const packet=(source,label)=>data[source].receipts.find(r=>r.captureFile===`${source}-${label}-current.json.gz`)

test('Lumber preserves absent native country and its concrete employer-address country inference',async()=>{
 const jobs=lumber.readCurrentLumberBoard(packet('lumber','declared').body)
 assert.ok(jobs.every(job=>job.sourceNativeCountry===null))
 assert.equal(jobs[0].sourceCountryEvidence.kind,'inferred-from-current-employer-address')
 assert.match(jobs[0].sourceCountryEvidence.address,/Portland, OR 97224/)
})

for(const source of ['lumber','encompass'])test(source+' checks active corporate and board recruitment handoffs',()=>{
 const check=source==='lumber'?lumber.assertCurrentLumberHandoffs:encompass.assertCurrentEncompassHandoffs
 assert.equal(typeof check,'function')
 for(const label of ['initial','declared']){
  const r=packet(source,label);assert.doesNotThrow(()=>check(r.body,r.url))
  for(const extra of [
   '<a href="https://other.example/jobs">Other vacancies</a>',
   '<button onclick="location.href=\'https://other.example/jobs\'">Open roles</button>',
   '<iframe src="https://other.example/jobs"></iframe>',
   '<iframe srcdoc="&lt;a href=&quot;https://other.example/jobs&quot;&gt;Jobs&lt;/a&gt;"></iframe>',
  ])assert.throws(()=>check(r.body.replace('</body>',extra+'</body>'),r.url),/handoff|navigation|embedded/i)
  assert.doesNotThrow(()=>check(r.body.replace('</body>','<template><a href="https://other.example/jobs">Jobs</a></template></body>'),r.url))
 }
})
