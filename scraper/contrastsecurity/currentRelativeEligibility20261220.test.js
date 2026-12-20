import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {FEED} from './currentConfiguredBoard20261120.js'
import {sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-publication-20261220.json.gz',import.meta.url)))),id='dce2776d-d233-4710-be27-6eddb003cccd',at=new Date(fixture.sourceClocks[0].epoch).toISOString(),provider=getScraperCatalog().find(row=>row.source==='contrastsecurity')
function collect(line,carrier='both'){
 const calls=[];let mutations=0,harnessError
 const promise=createCatalogScraper(provider).run({now:()=>at,requestIntervalMs:0,fetchImpl:async(url,init)=>{try{const packet=fixture.packets[calls.length];assert.ok(packet,'No uncaptured read');assert.equal(url,packet.url);assert.deepEqual({method:init.method,redirect:init.redirect,credentials:init.credentials,headers:init.headers},packet.request);let body=Buffer.from(packet.bodyBase64,'base64');if(url===FEED){const model=JSON.parse(body),row=model.jobs.find(row=>row.id===id);assert.ok(row);if(carrier!=='plain')row.descriptionHtml+='<p>'+line+'</p>';if(carrier!=='html')row.descriptionPlain+='\n'+line;body=Buffer.from(JSON.stringify(model));mutations++}calls.push(url);return Object.defineProperties(new Response(body,{status:packet.status,headers:packet.headers}),{url:{value:packet.finalURL},redirected:{value:packet.redirected}})}catch(error){harnessError=error;throw error}}}).then(jobs=>{if(harnessError)throw harnessError;return jobs})
 return {promise,calls,get mutations(){return mutations}}
}
const eligibility=[
 'You will support candidates based in India who are eligible to apply for this role.',
 'You will support candidates based in India who are eligible for this role.',
 'This role supports employees based in India that are eligible to apply for this position.',
 'You will support candidates based in India who may apply for this role.',
]
for(const line of eligibility)test('relative current-role eligibility prevents configured foreign-only result: '+line,async()=>{const io=collect(line);await assert.rejects(io.promise,error=>error.nativeContradiction===true&&error.lifecycleCleanupAllowed===false&&error.sourceScopeComplete===false);assert.equal(io.calls.length,3);assert.equal(io.mutations,1)})
for(const line of[
 'You will be supporting candidates based in India.',
 'You will support candidates based in India who use Hex.',
 'You will support candidates based in India who are eligible for a customer benefit program.',
 'You will support candidates based in India who are eligible to apply for a product trial.',
 'You will support candidates based in the United Kingdom who are eligible to apply for this role.',
 'You will support candidates based in India, and candidates based in the United Kingdom who are eligible to apply for this role.',
])test('unrelated business or same-country relative clause preserves full record: '+line,async()=>{const io=collect(line),jobs=await io.promise;assert.equal(io.calls.length,6);assert.equal(io.mutations,2);assert.equal(sourceLifecycleCleanupForbidden(jobs),true);const audit=jobs.nativeCollectionEvidence;assert.equal(audit.configuredBoardClosingQualified,true);for(const rows of [audit.nativeOpeningInventory,audit.nativeClosingInventory]){const row=rows.find(row=>row.id===id);assert.ok(row.descriptionPlain.endsWith(line));assert.ok(row.descriptionHtml.endsWith('<p>'+line+'</p>'))}})
for(const carrier of ['html','plain'])test('relative eligibility in '+carrier+' alone is held',async()=>{const io=collect(eligibility[0],carrier);await assert.rejects(io.promise,error=>error.nativeContradiction===true&&error.lifecycleCleanupAllowed===false);assert.equal(io.calls.length,3);assert.equal(io.mutations,1)})
