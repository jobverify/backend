import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createTeachForIndiaScraper} from '../../scraper/teachforindia/script.js'
import {readInventoryEvidence} from '../utils/inventoryEvidence.js'
import {readCurrentTfiInventory,readCurrentTfiDetail,verifyCurrentTfiClient} from '../../scraper/teachforindia/currentData20261206.js'
const receipts=JSON.parse(gunzipSync(readFileSync(new URL('../../scraper/teachforindia/test-data/current-complete-20261206.json.gz',import.meta.url)))).receipts
receipts.push(JSON.parse(gunzipSync(readFileSync(new URL('../../scraper/teachforindia/test-data/contact-offices-20261206.json.gz',import.meta.url)))))
const part=label=>structuredClone(receipts.find(r=>r.captureFile===`teachforindia-${label}-current.json.gz`))
test('Teach For India reads the populated bound job map instead of treating ng-show empty copy as current inventory',async()=>{
 let boardCount=0;const calls=[]
 const page=async url=>{calls.push(url);const r=url===part('declared').url?part(boardCount++?'closing':'declared'):structuredClone(receipts.find(r=>r.url===url));assert.ok(r,'Unexpected current URL '+url);return{...r,html:r.body}}
 const jobs=await createTeachForIndiaScraper().run({fetchPage:page,fetchText:async url=>(await page(url)).html,postJson:async()=>{throw Error('No speculative remoting query')}})
 assert.equal(jobs.length,31);assert.ok(jobs.every(j=>j.sourceDetailComplete===true&&j.country==='India'&&j.sourceNativeCountry===null))
 assert.ok(jobs.every(j=>j.applyUrl===j.sourceUrl&&!j.applyUrl.startsWith('mailto:')))
 assert.equal(jobs.nativeCollectionEvidence.observedRows,34)
 assert.equal(jobs.nativeCollectionEvidence.heldVacancies.length,3)
 assert.deepEqual(jobs.nativeCollectionEvidence.heldVacancies.map(j=>j.jobId).sort(),['a0iOW00000Dayz3YAB','a0iOW00000DazQTYAZ','a0iOW00000Dj0dtYAB'].sort())
 assert.equal(readInventoryEvidence(jobs)?.status,'coverage-gap');assert.equal(readInventoryEvidence(jobs)?.listingComplete,false)
 assert.equal(jobs.nativeCollectionEvidence.fullDescriptions,34);assert.equal(boardCount,2)
})
test('Teach For India requires active bound native data and current public controller contracts',()=>{
 const html=part('declared').body
 for(const changed of [html.replace('var jobs =','var historicalJobs ='),html.replace('values in recentlyPostedJobs[key]','values in archivedJobs[key]'),`<template>${html}</template>`,html+'<script>var jobs = {};</script>'])assert.throws(()=>readCurrentTfiInventory(changed),/native data|controller|bound/)
 assert.equal(verifyCurrentTfiClient(part('client').body),true)
 assert.throws(()=>verifyCurrentTfiClient(part('client').body.replace('$scope.recentlyPostedJobs=jobs;','$scope.recentlyPostedJobs=archivedJobs;')),/not bound/)
 assert.equal(verifyCurrentTfiClient(part('detail-client').body,true),true)
})
test('Teach For India rejects mismatched detail identity and missing criteria without using page boilerplate',()=>{
 const job=readCurrentTfiInventory(part('declared').body).jobs[0],html=receipts.find(r=>r.url===job.sourceUrl).body
 assert.throws(()=>readCurrentTfiDetail(html.replaceAll(job.jobId,'a0iOW0000000000XXX'),job),/identity/)
 const matched=html.match(/var jobDes=([\s\S]*?);\s*var label/),data=JSON.parse(matched[1]);delete data.Responsibilities__c
 assert.throws(()=>readCurrentTfiDetail(html.replace(matched[1],JSON.stringify(data)),job),/criteria missing/)
 assert.throws(()=>readCurrentTfiDetail(html.replaceAll('ng-click="emailPop();"','ng-click="removed();"'),job),/application control/)
})
test('Teach For India stops the source immediately on denied first detail, preserving the original receipt',async()=>{
 const calls=[];await assert.rejects(createTeachForIndiaScraper().run({fetchPage:async url=>{
  calls.push(url);const r=structuredClone(receipts.find(r=>r.url===url));assert.ok(r)
  if(url.includes('/job?id='))return{status:403,url,headers:{'cf-mitigated':'challenge'},html:'<title>Just a moment...</title>'}
  return{...r,html:r.body}
 }}),error=>error.failureKind==='blocked_or_access_denied'&&error.status===403&&error.abortRetries&&error.originalResponse.headers['cf-mitigated']==='challenge')
 assert.equal(calls.length,5)
})
