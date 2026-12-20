import fs from 'node:fs'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {run,createKodNestScraper} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
globalThis.fetch=async()=>{throw Error('Uncaptured network forbidden')}
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-publication-20261220.json.gz',import.meta.url))))
function transport(){
 const calls=[]
 return{calls,fetch:async(url,init)=>{
  const packet=fixture.packets[calls.length%4];assert.ok(calls.length<8&&packet.url===url,'Only the exact current publisher cohort')
  calls.push({url,method:init.method,redirect:init.redirect,credentials:init.credentials})
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
  return Object.defineProperties(new Response(Buffer.from(packet.bodyBase64,'base64'),{status:packet.status,headers:packet.headers}),{url:{value:packet.finalURL},redirected:{value:packet.redirected}})
 }}
}
for(const entry of ['public-default','factory-response','registered-default'])test(entry+' retains current employer retirement mapping as unqualified data',async t=>{
 const io=transport();t.mock.method(globalThis,'fetch',io.fetch)
 let jobs
 try{jobs=await(entry==='public-default'?run({requestIntervalMs:0}):entry==='factory-response'?createKodNestScraper({fetchImpl:io.fetch,requestIntervalMs:0}).run():createCatalogScraper(getScraperCatalog().find(item=>item.source==='kodnest')).run({requestIntervalMs:0}))}
 catch(error){assert.fail('Expected retained current retirement data: '+String(error?.name)+': '+String(error?.message).slice(0,350))}
 assert.equal(jobs.length,0);assert.equal(io.calls.length,8)
 assert.deepEqual(io.calls.map(item=>item.url),[...fixture.packets,...fixture.packets].map(item=>item.url))
 const audit=jobs.nativeCollectionEvidence
 assert.equal(audit.source,'kodnest');assert.equal(audit.observedRecordCount,1);assert.equal(audit.observedVacancyCount,0);assert.equal(audit.qualifiedRecordCount,0)
 assert.equal(audit.recordKind,'mixed');assert.equal(audit.rawPages.length,8)
 assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.sourceScopeComplete,false)
 assert.equal(audit.sourceBrowserPublicationComplete,false);assert.equal(audit.sourceApplicationQualificationComplete,false);assert.equal(audit.lifecycleCleanupAllowed,false)
 assert.equal(audit.publisherProgrammesExecuted,false);assert.equal(audit.protectedCarrierValuesInterpreted,false);assert.equal(audit.studentJobBoardSubstituted,false)
 assert.deepEqual(audit.observations[0].sourceNativeRecord.retiredRoot,{from:'/career',to:'/',action:'301',note:'Legacy page archived'})
 assert.deepEqual(audit.observations[0].sourceNativeRecord.retiredPrefix,['/career/','/'])
 assert.equal(audit.observations[0].qualified,false);assert.equal(audit.observations[0].country,null)
 assert.ok(audit.opening.programme.originalSource.length>700000);assert.equal(audit.opening.programme.owners.length,10)
 const inventory=readInventoryEvidence(jobs);assert.equal(inventory.status,'coverage-gap');assert.equal(inventory.listingComplete,false);assert.equal(inventory.reportedTotal,null);assert.equal(inventory.lifecycleCleanupAllowed,false)
 const observation=readSourceObservationEvidence(jobs,'kodnest');assert.equal(observation.observedRecordCount,1);assert.equal(observation.observedVacancyCount,0)
 assert.equal(jobs.emptyOnlyRecruitmentRecovery,undefined);assert.equal(jobs.softFailureRecruitmentRecovery,undefined)
})
