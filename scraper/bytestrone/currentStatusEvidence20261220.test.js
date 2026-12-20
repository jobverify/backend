import fs from 'node:fs'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const packets=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-discovery-20261220.json.gz',import.meta.url)))).packets
const at='2026-12-19T22:00:00.000Z'
for(const statuses of[[200,200],[404,200],[200,404],[404,404]])test('Configured missing-page audit preserves received phase statuses '+statuses.join('/'),async()=>{
 const requests=[]
 const jobs=await run({now:at,requestIntervalMs:0,fetchImpl:async(url,init)=>{
  const index=requests.length,p=packets[index%3],status=index%3===0?statuses[index/3]:p.status
  assert(index<6);assert.equal(url,p.url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');requests.push({url,status})
  return Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status,headers:p.headers}),'url',{value:p.finalURL})
 }})
 const audit=jobs.nativeCollectionEvidence,inventory=readInventoryEvidence(jobs)
 assert.equal(requests.length,6);assert.deepEqual(audit.observations.map(p=>p.handoff.status),statuses)
 assert.deepEqual(audit.acquisition.receipts.filter(r=>r.requestedURL===packets[0].url).map(r=>r.status),statuses)
 assert.equal(jobs.length,0);assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(inventory.listingComplete,false);assert.equal(inventory.lifecycleCleanupAllowed,false)
})
for(const[atRead,status]of[[0,201],[1,404]])test('The configured missing-page exception does not admit status '+status+' at read '+(atRead+1),async()=>{
 let calls=0,bodyReads=0,cancels=0
 await assert.rejects(run({now:at,requestIntervalMs:0,fetchImpl:async(url)=>{
  const index=calls++,p=packets[index%3];assert.equal(url,p.url)
  if(index===atRead)return{status,url:p.finalURL,headers:new Headers(p.headers),body:{getReader(){bodyReads++;throw Error('Unadmitted response body must remain unread')},cancel(){cancels++;return Promise.resolve()}}}
  return Object.defineProperty(new Response(Buffer.from(p.bodyBase64,'base64'),{status:p.status,headers:p.headers}),'url',{value:p.finalURL})
 }}),e=>e?.status===status)
 await new Promise(resolve=>setImmediate(resolve));assert.equal(calls,atRead+1);assert.equal(bodyReads,0);assert.equal(cancels,1)
})
