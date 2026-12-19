import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {extractJobsFromRecruitHtml} from '../../scraper/mobileum/script.js'
import {runCurrentApplicant,readApplicantDetail,readApplicantInventory,hasCurrentCareersSignal} from '../../scraper/mobileum/currentApplicant20261206.js'
import {readInventoryEvidence} from '../utils/inventoryEvidence.js'
import {readNativeDocument} from '../utils/activeNativeHtml.js'
const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('../../scraper/mobileum/test-data/current-declared-20261206.json.gz',import.meta.url))))
const html=Buffer.from(capture.responses[0].rawBodyBase64,'base64').toString()
const initial=JSON.parse(gunzipSync(fs.readFileSync(new URL('../../scraper/mobileum/test-data/current-initial-20261206.json.gz',import.meta.url))))
const details=JSON.parse(gunzipSync(fs.readFileSync(new URL('../../scraper/mobileum/test-data/current-details-20261206.json.gz',import.meta.url))))
const body=r=>Buffer.from(r.rawBodyBase64,'base64').toString()
test('Mobileum reads every active current Salesforce data row with row handlers and nested spans',()=>{
 const jobs=extractJobsFromRecruitHtml(html)
 assert.deepEqual(jobs.map(j=>[j.jobId,j.country,j.city]),[['VN5872','India','Bengaluru'],['VN5469','India','Bengaluru'],['VN5875','India','Bengaluru']])
 assert.equal(jobs[0].title,'Director - Quality Engineering')
})
test('Mobileum reconciles the captured complete India inventory and all three full native descriptions',async()=>{
 const receipts=[...initial.responses,...capture.responses,...details.responses],calls=[]
 const jobs=await runCurrentApplicant({now:()=>details.capturedAt,fetchImpl:async(url,options)=>{
  const r=receipts[calls.length];assert.equal(url,r.url);assert.equal(options.method,'GET');assert.equal(options.redirect,'manual');calls.push(url)
  return Object.defineProperty(new Response(body(r),{status:r.status,headers:r.headers}),'url',{value:r.finalUrl})
 }})
 assert.equal(calls.length,6);assert.equal(jobs.length,3);assert.ok(jobs.every(j=>j.sourceDetailComplete&&j.sourceDescription.includes('Must-have skills')&&j.sourceScopeComplete))
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory');assert.equal(readInventoryEvidence(jobs).listingComplete,true)
 assert.ok(jobs.every(j=>j.postingDate==='2026-07-22'&&j.sourcePostingDate==='2026-07-22'))
})
test('Mobileum keeps missing country, extra pages and hidden table decoys out of complete inventory',()=>{
 assert.equal(readApplicantInventory(html.replaceAll('>India<','><')).complete,false)
 assert.equal(readApplicantInventory(html.replace('Page 1 of 1','Page 1 of 2')).complete,false)
 assert.equal(readApplicantInventory(html.replaceAll('dataRow','unreviewedRow')).complete,false)
 assert.throws(()=>readApplicantInventory('<template>'+html+'</template>'),/table identity/)
 assert.equal(hasCurrentCareersSignal('<template>'+body(initial.responses[0])+'</template>'),false)
})
test('Mobileum requires matching detail identity, country and authored criteria',()=>{
 const job=extractJobsFromRecruitHtml(html)[0],detail=body(details.responses[0])
 assert.throws(()=>readApplicantDetail(detail.replaceAll('VN5872','VN9999'),job,job.sourceUrl),/identity/)
 assert.throws(()=>readApplicantDetail(detail.replaceAll('>India<','>Germany<'),job,job.sourceUrl),/geography/)
 assert.throws(()=>readApplicantDetail(detail.replace('Must-have skills','Missing'),job,job.sourceUrl),/criteria/)
 const d=readNativeDocument(detail),raw=d.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')[0].raw,schema=JSON.parse(raw)
 for(const patch of [{datePosted:'2099-01-01'},{validThrough:'2026-01-01'},{hiringOrganization:{name:'Another employer'}},{jobLocation:{address:{addressCountry:'Germany',addressLocality:'Bengaluru'}}}]){
  assert.throws(()=>readApplicantDetail(detail.replace(raw,JSON.stringify({...schema,...patch})),job,job.sourceUrl))
 }
})
test('Mobileum stops after a denied detail and does not read the next detail or closing inventory',async()=>{
 const calls=[]
 const jobs=await runCurrentApplicant({fetchImpl:async url=>{
  calls.push(url);const r=[...initial.responses,...capture.responses][calls.length-1]
  return Object.defineProperty(new Response(r?body(r):'Access denied',{status:r?200:403}),'url',{value:url})
 }})
 assert.equal(calls.length,3);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(jobs.nativeCollectionEvidence.heldVacancies[0].failureKind,'blocked_or_access_denied')
})
