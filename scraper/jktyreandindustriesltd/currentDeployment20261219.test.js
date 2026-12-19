import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run,createJkTyreAndIndustriesLtdScraper} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url))))
function transport(){const calls=[];return{calls,fetch:async(input,init={})=>{const url=String(input),packet=fixture.responses.find(item=>item.url===url);assert.ok(packet,'Only saved original publisher documents');calls.push({url,method:init.method,redirect:init.redirect,credentials:init.credentials});return Object.defineProperties(new Response(Buffer.from(packet.bodyBase64,'base64'),{status:packet.status,headers:packet.headers}),{url:{value:packet.finalURL},redirected:{value:packet.redirected}})}}}
async function successful(operation){try{return await operation()}catch(error){assert.fail('Expected current acquisition, received '+String(error?.name)+': '+String(error?.message).slice(0,500))}}
function verify(jobs,calls){
 assert.equal(jobs.length,0);assert.equal(calls.length,8)
 assert.ok(calls.every(call=>call.method==='GET'&&call.redirect==='manual'&&call.credentials==='omit'))
 const audit=jobs.nativeCollectionEvidence;assert.equal(audit.source,'jktyreandindustriesltd');assert.equal(audit.observedRecordCount,4);assert.equal(audit.observedVacancyCount,0)
 assert.equal(audit.recordKind,'departments');assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.lifecycleCleanupAllowed,false)
 assert.equal(audit.authoritativeCompanyEmpty,false);assert.equal(audit.sourceBrowserPublicationComplete,false);assert.equal(audit.rawPages.length,8)
 assert.deepEqual(audit.observations.map(item=>item.department),['Human Resources','Manufacturing','Marketing','Replacement Sales'])
 assert.ok(audit.observations.every(item=>item.qualified===false&&item.reason==='department-filter-option-not-a-vacancy'))
 const inventory=readInventoryEvidence(jobs);assert.equal(inventory.listingComplete,false);assert.equal(inventory.reportedTotal,null);assert.equal(inventory.lifecycleCleanupAllowed,false)
 assert.equal(readSourceObservationEvidence(jobs,'jktyreandindustriesltd').observedVacancyCount,0)
}
test('default current route retains explicit empty publication and department options without promoting company zero',async t=>{
 const io=transport();t.mock.method(globalThis,'fetch',io.fetch)
 const jobs=await successful(()=>run({requestIntervalMs:0}));verify(jobs,io.calls)
})
test('factory full-Response route uses the same current declared GET chain without a fixture date',async t=>{
 const io=transport();t.mock.method(globalThis,'fetch',io.fetch)
 const jobs=await successful(()=>createJkTyreAndIndustriesLtdScraper({fetchImpl:io.fetch,requestIntervalMs:0}).run());verify(jobs,io.calls)
})
