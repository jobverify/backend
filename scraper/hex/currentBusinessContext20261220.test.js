import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {qualifyHexNativeFeedCriteria,readCurrentHexInventory,inspectCurrentHexRole} from './currentPublished20261120.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-complete-20261220.json.gz',import.meta.url)))),feed='https://api.ashbyhq.com/posting-api/job-board/hex',id='5cd0e16b-9f39-4026-a6d0-e9ae7e6ad777',text=packet=>Buffer.from(packet.bodyBase64,'base64').toString(),record=JSON.parse(text(fixture.packets.find(packet=>packet.url===feed))).jobs.find(row=>row.id===id),inventory=readCurrentHexInventory(text(fixture.packets[0]),{observedAt:fixture.sourceNow}),card=inventory.cards.find(row=>row.url==='https://hex.tech/careers/engineering-director-agent-%26-analytics/'),own=inspectCurrentHexRole(text(fixture.packets.find(packet=>packet.url===card.url)),card,{observedAt:fixture.sourceNow})
const changed=(line,carrier='both')=>({...record,descriptionHtml:record.descriptionHtml+(carrier==='plain'?'':'<p>'+line+'</p>'),descriptionPlain:record.descriptionPlain+(carrier==='html'?'':'\n'+line)}),held=error=>error?.nativeContradiction===true&&error.lifecycleCleanupAllowed===false&&error.sourceScopeComplete===false
const business=[
 'Applicants based in the United States will support candidates based in India.',
 'Applicants based in the United States will support employees based in India.',
 'You will support candidates based in India.',
 'This role supports employees based in India.',
 'Applicants based in the United States will support customers based in India.',
 'You will support the candidates based in India.',
]
for(const line of business)test('business-object location leaves applicant scope unchanged: '+line,()=>{const before=JSON.stringify(record),value=qualifyHexNativeFeedCriteria(changed(line),own,fixture.sourceNow);assert.equal(value.endsWith(line),true);assert.equal(JSON.stringify(record),before)})
for(const line of[
 'Applicants based in India will support candidates based in the United States.',
 'You will support candidates based in India, and applicants based in India are also eligible for this role.',
 'Applicants based in the United States will support candidates based in India, and candidates based in India are also eligible.',
 'You will support candidates based in India while applicants based in India may apply.',
 'You will support candidates based in India; applicants based in India are eligible.',
 'This role supports employees based in India and applicants based in India are eligible.',
])test('genuine applicant declaration remains constrained beside business object: '+line,()=>{assert.throws(()=>qualifyHexNativeFeedCriteria(changed(line),own,fixture.sourceNow),held)})
for(const carrier of ['html','plain'])test('independent '+carrier+' applicant declaration still holds beside a business object',()=>{assert.throws(()=>qualifyHexNativeFeedCriteria(changed('You will support candidates based in India, and applicants based in India are also eligible.',carrier),own,fixture.sourceNow),held)})
test('registered whole-record business-object counterfactual consumes all genuine request positions and retains all original criteria',async()=>{
 let reads=0,mutations=0
 const jobs=await createCatalogScraper(getScraperCatalog().find(row=>row.source==='hex')).run({requestIntervalMs:0,now:fixture.sourceNow,fetchImpl:async(url,init)=>{const packet=fixture.packets[reads++];assert.ok(packet,'No uncaptured read');assert.equal(url,packet.url);assert.deepEqual({method:init.method,redirect:init.redirect,credentials:init.credentials,headers:init.headers},packet.request);let body=Buffer.from(packet.bodyBase64,'base64');if(url===feed){const model=JSON.parse(body);model.jobs=model.jobs.map(row=>row.id===id?changed(business[0]):row);body=Buffer.from(JSON.stringify(model));mutations++}return Object.defineProperties(new Response(body,{status:packet.status,headers:packet.headers}),{url:{value:packet.finalURL},redirected:{value:packet.redirected}})}})
 assert.equal(reads,95);assert.equal(mutations,3);assert.equal(jobs.length,0);const audit=jobs.nativeCollectionEvidence,matches=[...audit.nativeSnapshots.flatMap(snapshot=>snapshot.nativeFeed.jobs.filter(row=>row.id===id)),audit.finalNativeFeed.jobs.find(row=>row.id===id)];assert.equal(matches.length,3);for(const row of matches){assert.equal(row.descriptionPlain,changed(business[0]).descriptionPlain);assert.equal(row.descriptionHtml,changed(business[0]).descriptionHtml)}
})
