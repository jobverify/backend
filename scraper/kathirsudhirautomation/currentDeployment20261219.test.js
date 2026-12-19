import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run,createKathirSudhirAutomationScraper} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url))))
function transport(){const calls=[];return{calls,fetch:async(input,init={})=>{const url=String(input),packet=fixture.responses.find(item=>item.url===url);calls.push({url,method:init.method,redirect:init.redirect,credentials:init.credentials});assert.ok(packet&&calls.length<=4,'Only four saved declared documents');return Object.defineProperties(new Response(Buffer.from(packet.bodyBase64,'base64'),{status:packet.status,headers:packet.headers}),{url:{value:packet.finalURL},redirected:{value:packet.redirected}})}}}
async function successful(operation){try{return await operation()}catch(error){assert.fail('Expected held current publication, received '+String(error?.name)+': '+String(error?.message).slice(0,400))}}
function verify(jobs,calls){
 assert.equal(jobs.length,0);assert.equal(calls.length,4);assert.ok(calls.every(item=>item.method==='GET'&&item.redirect==='manual'&&item.credentials==='omit'))
 const audit=jobs.nativeCollectionEvidence;assert.equal(audit.source,'kathirsudhirautomation');assert.equal(audit.recordKind,'mixed')
 assert.equal(audit.observedRecordCount,9);assert.equal(audit.observedVacancyCount,8);assert.equal(audit.qualifiedRecordCount,0);assert.equal(audit.heldRecordCount,9)
 assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.sourceBrowserPublicationComplete,false);assert.equal(audit.sourceApplicationQualificationComplete,false);assert.equal(audit.lifecycleCleanupAllowed,false)
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.rawPages.length,4)
 assert.equal(audit.observations.filter(item=>item.kind==='literal-role-data').length,8);assert.equal(audit.observations.at(-1).kind,'internship-intake-signal')
 assert.ok(audit.observations.every(item=>item.qualified===false&&item.country===null))
 const records=audit.observations.slice(0,8).map(item=>item.sourceNativeRecord);assert.equal(records[0].title,'Sales & Business Development Executive');assert.equal(records.at(-1).title,'Export Sales Executive')
 assert.ok(records.every(item=>item.responsibilities.length>0&&item.benefits.length===2&&item.fullQual&&item.apply))
 const inventory=readInventoryEvidence(jobs);assert.equal(inventory.listingComplete,false);assert.equal(inventory.reportedTotal,null);assert.equal(inventory.lifecycleCleanupAllowed,false)
 assert.equal(readSourceObservationEvidence(jobs,'kathirsudhirautomation').observedRecordCount,9)
 assert.equal(jobs.emptyOnlyRecruitmentRecovery,undefined);assert.equal(jobs.softFailureRecruitmentRecovery,undefined)
}
for(const entry of ['public-default','factory-response','registered-default'])test(entry+' preserves eight literal roles and internship as unresolved observations',async t=>{
 const io=transport();t.mock.method(globalThis,'fetch',io.fetch)
 const operation=entry==='public-default'?()=>run({requestIntervalMs:0}):entry==='factory-response'?()=>createKathirSudhirAutomationScraper({fetchImpl:io.fetch,requestIntervalMs:0}).run():()=>createCatalogScraper(getScraperCatalog().find(item=>item.source==='kathirsudhirautomation')).run({requestIntervalMs:0})
 const jobs=await successful(operation);verify(jobs,io.calls)
})
