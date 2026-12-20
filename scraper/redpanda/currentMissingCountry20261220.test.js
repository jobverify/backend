import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {currentAuthority,HOME,FEED} from './currentPublisher20261120.js'
import {currentFeed} from './currentCollection20261120.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {assessSoftFailureAcquisition} from '../../scripts/softFailureAssessment20261113.mjs'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-missing-country-20261220.json.gz',import.meta.url)))),at=new Date(fixture.sourceClocks[0].epoch).toISOString(),text=p=>Buffer.from(p.bodyBase64,'base64').toString('utf8'),authority=currentAuthority(text(fixture.packets[0]),at),original=JSON.parse(text(fixture.packets[1])),id='8c4eec81-3f8f-40cf-9071-fa035c549a2d',provider=getScraperCatalog().find(row=>row.source==='redpanda')
const current=(change=()=>{})=>{const model=structuredClone(original);change(model.jobs.find(row=>row.id===id),model);return currentFeed(JSON.stringify(model),authority,at)}
function collect(change=()=>{}){
 const calls=[];let harnessError,mutations=0
 // Only the opening pair is genuine. These controls explicitly repeat it as
 // synthetic closing evidence, and never describe this as a current live run.
 const promise=createCatalogScraper(provider).run({now:()=>at,requestIntervalMs:0,fetchImpl:async(url,init)=>{
  try{
   const n=calls.length;assert(n<4);const p=fixture.packets[n%2];assert.equal(url,p.url);assert.deepEqual(Object.keys(init).sort(),['credentials','headers','method','redirect','signal']);assert.deepEqual({method:init.method,redirect:init.redirect,credentials:init.credentials,headers:init.headers},p.request);assert.equal(init.body,undefined)
   let body=text(p);if(url===FEED){const model=JSON.parse(body);if(change(model,n===3)){body=JSON.stringify(model);mutations++}}calls.push(url)
   return Object.defineProperties(new Response(body,{status:p.status,headers:p.headers}),{url:{value:p.finalURL},redirected:{value:p.redirected}})
  }catch(error){harnessError=error;throw error}
 }}).then(jobs=>{if(harnessError)throw harnessError;return jobs})
 return{calls,promise,get mutations(){return mutations}}
}
test('current original response pair preserves genuine missing primary and secondary countries',()=>{
 assert.equal(fixture.synthetic,false);assert.deepEqual(fixture.packets.map(p=>p.url),[HOME,FEED]);assert.equal(fixture.sourceClocks.length,3)
 for(const p of fixture.packets){const bytes=Buffer.from(p.bodyBase64,'base64');assert.equal(p.status,200);assert.equal(bytes.length,p.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),p.sha256)}
 const row=original.jobs.find(row=>row.id===id);assert.equal(original.jobs.length,18);assert.equal(row.location,'New York City');assert.equal(row.address.postalAddress.addressCountry,undefined);assert(row.secondaryLocations.every(place=>place.address.postalAddress.addressCountry===undefined))
})
test('missing country retains seventeen qualified foreign rows and one unqualified original',()=>{
 const collection=current();assert.equal(collection.rows.length,17);assert.equal(collection.unresolvedRows.length,1);const held=collection.unresolvedRows[0];assert.equal(held.id,id);assert.equal(held.country,null);assert.equal(held.failureKind,'coverage_gap');assert.deepEqual(held.originalRecord,original.jobs.find(row=>row.id===id));assert.equal(held.lifecycleCleanupAllowed,false)
 const spain=collection.rows.find(row=>row.id==='4c7f758f-3927-450e-8aa5-e10a9e81d7a7');assert.deepEqual(spain.countries,['Spain','Germany','United Kingdom']);assert.equal(spain.workplaces[0].address,null)
})
test('registered controlled closing repeat remains a coverage gap with all eighteen records observed',async()=>{
 const io=collect(),jobs=await io.promise,audit=jobs.nativeCollectionEvidence,assessment=assessSoftFailureAcquisition(provider,jobs)
 assert.equal(io.calls.length,4);assert.equal(jobs.length,0);assert.equal(audit.configuredBoardCurrentIndiaJobs,null);assert.equal(audit.configuredBoardClosingQualified,false);assert.equal(audit.foreignObservations.length,34);assert.equal(audit.unresolvedNativeRecords.length,2);assert(audit.unresolvedNativeRecords.every(row=>row.country===null&&row.id===id))
 assert.equal(readInventoryEvidence(jobs).status,'coverage-gap');assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.equal(assessment.runnerOutcome.success,false);assert.equal(assessment.runnerOutcome.softFailure,true);assert.equal(assessment.runnerOutcome.rawRecords,18);assert.equal(assessment.cleanupOptions.replaceExisting,false)
})
for(const value of [null,'','  '])test('native missing country value is held without inference: '+JSON.stringify(value),()=>{const collection=current(row=>{row.address.postalAddress.addressCountry=value});assert.equal(collection.unresolvedRows.length,1);assert.equal(collection.unresolvedRows[0].country,null);assert.equal(collection.rows.length,17)})
test('later typed country cannot erase an earlier unqualified opening observation',async()=>{
 const io=collect((model,closing)=>{if(!closing)return false;const row=model.jobs.find(row=>row.id===id);for(const place of [row,...row.secondaryLocations])place.address.postalAddress.addressCountry='United States';return true}),jobs=await io.promise
 assert.equal(io.mutations,1);assert.equal(jobs.nativeCollectionEvidence.unresolvedNativeRecords.length,1);assert.equal(jobs.nativeCollectionEvidence.configuredBoardCurrentIndiaJobs,null);assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})
test('closing removal of an unqualified row still changes the full declared membership',async()=>{
 const io=collect((model,closing)=>{if(!closing)return false;model.jobs=model.jobs.filter(row=>row.id!==id);return true});await assert.rejects(io.promise,/closing complete listed role membership differs/);assert.equal(io.mutations,1);assert.equal(io.calls.length,4)
})
for(const country of ['Atlantis','India'])test('present explicit '+country+' country cannot masquerade as a missing field',()=>{assert.throws(()=>current(row=>{row.address.postalAddress.addressCountry=country}),/native explicit workplace/);})
test('an unqualified country cannot hide a mismatched application identity',()=>{assert.throws(()=>current(row=>{row.applyUrl='https://other.example/apply'}),/application differs/)})
test('an unqualified row cannot hide a separate later role contradiction',()=>{assert.throws(()=>current((row,model)=>{model.jobs.at(-1).country='India'}),/native explicit workplace/)})
