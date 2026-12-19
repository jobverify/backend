import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,isCompleteScraperAttempt,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/configured-publication-20261206.json.gz',import.meta.url))))
const provider=getScraperCatalog().find(row=>row.source==='cashfreepayments')
globalThis.fetch=async()=>{throw Error('No live network in registered Cashfree fixture replay')}
const replay=edit=>{const reads=[],counts=new Map();return{reads,options:{fetchImpl:async(url,init)=>{
 assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
 const count=(counts.get(url)||0)+1;counts.set(url,count);reads.push(url)
 const rows=fixture.responses.filter(row=>new URL(row.requestedUrl).href===url),row=rows[Math.min(count-1,rows.length-1)]
 assert.ok(row,'Captured registered request only '+url)
 const value=edit?.(url,count,row)??row
 return Object.defineProperty(new Response(Buffer.from(value.bodyBase64,'base64'),{status:value.status,headers:value.headers}),'url',{value:value.url})
 }}}}
test('registered Cashfree path preserves36 complete India descriptions and accepts the reconciled configured inventory',async()=>{
 const control=replay(),jobs=await createCatalogScraper(provider).run(control.options),assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(jobs.length,36);assert.ok(jobs.every(row=>row.country==='India'&&row.sourceDetailComplete&&row.sourceDetailStatus==='complete'))
 assert.equal(readInventoryEvidence(jobs).status,'complete-inventory');assert.equal(readInventoryEvidence(jobs).reportedTotal,36)
 assert.equal(isCompleteScraperAttempt(assessment.runnerOutcome),true);assert.equal(sourceLifecycleCleanupForbidden(jobs),false)
 assert.equal(control.reads.length,26)
})
test('registered current country uncertainty remains partial after all other public scopes reconcile',async()=>{
 const control=replay((url,_count,row)=>{
  if(!url.includes('/api/internal/'))return row
  const payload=JSON.parse(Buffer.from(row.bodyBase64,'base64').toString());payload.data[0].ats_job.offices[0].country=null
  return{...row,bodyBase64:Buffer.from(JSON.stringify(payload)).toString('base64')}
 }),jobs=await createCatalogScraper(provider).run(control.options),assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(jobs.length,35);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
 assert.equal(isCompleteScraperAttempt(assessment.runnerOutcome),false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})

for(const foreignResponse of[false,true])test('registered denial stops after the first denied role'+(foreignResponse?' even with conflicting response identity':''),async()=>{
 const control=replay((url,_count,row)=>url.includes('/4585-')?{...row,status:403,url:foreignResponse?'https://foreign.example/denied':row.url,bodyBase64:Buffer.from('Forbidden').toString('base64')}:row)
 await assert.rejects(createCatalogScraper(provider).run(control.options),error=>error.httpStatus===403&&error.abortRetries===true)
 assert.equal(control.reads.length,4);assert.ok(control.reads.at(-1).includes('/4585-'))
})
