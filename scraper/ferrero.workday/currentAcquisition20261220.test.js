import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import test from 'node:test'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {JOBS} from './nativeModels.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261220/current-http.json.gz',import.meta.url)))),provider=getScraperCatalog().find(p=>p.source==='ferrero')
function transport(change){let calls=0;return{get calls(){return calls},fetchImpl:async(url,init)=>{
 const p=fixture.packets[calls++];assert(p,'no uncaptured request');assert.equal(url,p.url);assert.equal(init.method,'GET');assert.equal(init.redirect,'follow');assert.equal(init.credentials,'omit')
 const b=Buffer.from(p.bodyBase64,'base64');assert.equal(createHash('sha256').update(b).digest('hex'),p.sha256)
 const html=change?change(p,b.toString('utf8')):b.toString('utf8')
 return Object.defineProperties(new Response(html,{status:p.status,headers:p.headers}),{url:{value:p.finalURL},redirected:{value:p.redirected}})
}}}
test('genuine current acquisition retains all11 native rows,20 complete server models and genuine unread/lifecycle holds',async()=>{
 const io=transport(),jobs=await createCatalogScraper(provider).run({fetchImpl:io.fetchImpl,now:()=>fixture.observedAt}),audit=jobs.nativeCollectionEvidence
 assert.equal(io.calls,28);assert.equal(jobs.length,0);assert.equal(readSourceObservationEvidence(jobs,'ferrero').observedVacancyCount,11)
 assert.deepEqual(audit.opening.rows,audit.closing.rows);assert.equal(audit.openingRoles.length,10);assert.equal(audit.closingRoles.length,10)
 assert.equal(audit.heldRoles.length,11);assert.equal(audit.heldRoles.filter(r=>r.reason==='native-detail-unread-budget').length,1)
 assert.equal(audit.heldRoles.filter(r=>r.reason==='native-validThrough-is-past').length,10)
 for(const role of[...audit.openingRoles,...audit.closingRoles]){
  assert.equal(role.modelComplete,true);assert.equal(role.modelScope,'complete-server-published-role');assert.equal(role.externalClientRuntimeReviewed,false);assert.equal(role.criteriaText,role.schema.description)
  assert.equal(role.originalBodySHA256,createHash('sha256').update(role.originalRawHTML).digest('hex'))
  assert(fixture.packets.some(p=>p.url===role.url&&p.bodyBase64===Buffer.from(role.originalRawHTML).toString('base64')))
 }
 assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyIndiaZeroProven,false);assert.equal(audit.lifecycleCleanupAllowed,false)
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
test('closing current-form hidden successful control remains a source failure with genuine opening observations retained',async()=>{
 let forms=0
 const io=transport((p,html)=>p.url===JOBS&&++forms===2?html.replace(/(<form\b[^>]*id="views-exposed-form-jobs-jobs"[^>]*>)/,'$1<input type="hidden" name="country[United States]" value="United States">'):html)
 await assert.rejects(createCatalogScraper(provider).run({fetchImpl:io.fetchImpl,now:()=>fixture.observedAt}),error=>{
  assert.match(error.message,/country GET controls/);assert.equal(error.recruitmentObservations.opening.rows.length,11)
  assert.equal(error.lifecycleCleanupAllowed,false);return true
 })
 assert.equal(io.calls,26)
})
