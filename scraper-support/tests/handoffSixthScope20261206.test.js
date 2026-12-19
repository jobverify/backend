import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import * as lumber from '../../scraper/lumber/currentInventory20261206.js'
import * as encompass from '../../scraper/encompass/currentFeed20261206.js'
import * as tfi from '../../scraper/teachforindia/currentData20261206.js'

const fixture=source=>JSON.parse(gunzipSync(fs.readFileSync(new URL(`../../scraper/${source}/test-data/current-complete-20261206.json.gz`,import.meta.url))))
const data={lumber:fixture('lumber'),encompass:fixture('encompass'),teachforindia:fixture('teachforindia')}
const packet=(source,label)=>data[source].receipts.find(r=>r.captureFile===`${source}-${label}-current.json.gz`)
const contacts=JSON.parse(gunzipSync(fs.readFileSync(new URL('../../scraper/teachforindia/test-data/contact-offices-20261206.json.gz',import.meta.url))))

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

test('Teach country requires current matching employer office addresses, preserving native absence and unsupported places',()=>{
 assert.equal(typeof tfi.readCurrentTfiOffices,'function')
 const offices=tfi.readCurrentTfiOffices(contacts.body),html=packet('teachforindia','declared').body
 const unqualified=tfi.readCurrentTfiInventory(html);assert.ok(unqualified.jobs.every(j=>j.country===null))
 const inventory=tfi.readCurrentTfiInventory(html,offices)
 assert.equal(inventory.jobs.filter(j=>j.country==='India').length,31)
 assert.ok(inventory.jobs.every(j=>j.sourceNativeCountry===null))
 assert.equal(inventory.jobs.find(j=>j.jobId==='a0iOW00000Dj0dtYAB').country,null)
 assert.equal(inventory.jobs.find(j=>j.jobId==='a0iOW00000Dayz3YAB').country,null)
 assert.equal(inventory.jobs.find(j=>j.jobId==='a0iOW00000DazQTYAZ').country,null)
 const mumbai=inventory.jobs.find(j=>j.nativeLocation==='Mumbai')
 assert.match(mumbai.sourceCountryEvidence.addresses[0].address,/Mumbai, Maharashtra - 400079/)
 assert.equal(mumbai.sourceCountryEvidence.kind,'inferred-from-current-employer-address')
 const conflicting=html.replace(/"Location__c"\s*:/,'"Country__c":"United States","Location__c":')
 assert.equal(conflicting!==html,true,'Mutation reaches native geography');assert.throws(()=>tfi.readCurrentTfiInventory(conflicting,offices),/country or workplace fields/)
 for(const [before,after]of [['Mumbai, Maharashtra - 400079','Mumbai, Maharashtra - 400080'],['Bengaluru, Karnataka - 560038','Bengaluru, United States - 560038'],['Teach For India','Other Employer']])assert.throws(()=>tfi.readCurrentTfiOffices(contacts.body.replace(before,after)),/office|address|employer/i)
})
