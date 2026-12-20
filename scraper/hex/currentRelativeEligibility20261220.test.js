import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {qualifyHexNativeFeedCriteria,readCurrentHexInventory,inspectCurrentHexRole} from './currentPublished20261120.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-complete-20261220.json.gz',import.meta.url)))),feed='https://api.ashbyhq.com/posting-api/job-board/hex',id='5cd0e16b-9f39-4026-a6d0-e9ae7e6ad777',text=p=>Buffer.from(p.bodyBase64,'base64').toString(),record=JSON.parse(text(fixture.packets.find(p=>p.url===feed))).jobs.find(row=>row.id===id),inventory=readCurrentHexInventory(text(fixture.packets[0]),{observedAt:fixture.sourceNow}),card=inventory.cards.find(row=>row.url==='https://hex.tech/careers/engineering-director-agent-%26-analytics/'),own=inspectCurrentHexRole(text(fixture.packets.find(p=>p.url===card.url)),card,{observedAt:fixture.sourceNow})
const changed=(line,carrier='both')=>({...record,descriptionHtml:record.descriptionHtml+(carrier==='plain'?'':'<p>'+line+'</p>'),descriptionPlain:record.descriptionPlain+(carrier==='html'?'':'\n'+line)}),held=error=>error?.nativeContradiction===true&&error.lifecycleCleanupAllowed===false&&error.sourceScopeComplete===false
const eligibility=[
 'You will support candidates based in India who are eligible to apply for this role.',
 'You will support candidates based in India who are eligible for this role.',
 'This role supports employees based in India that are eligible to apply for this position.',
 'You will support candidates based in India who may apply for this role.',
]
for(const line of eligibility)test('relative current-role eligibility remains a country constraint: '+line,()=>{assert.throws(()=>qualifyHexNativeFeedCriteria(changed(line),own,fixture.sourceNow),held)})
for(const line of[
 'You will be supporting candidates based in India.',
 'You will support candidates based in India who use Hex.',
 'You will support candidates based in India who are eligible for a customer benefit program.',
 'You will support candidates based in India who are eligible to apply for a product trial.',
 'You will support candidates based in the United States who are eligible to apply for this role.',
 'You will support candidates based in India, and candidates based in the United States who are eligible to apply for this role.',
])test('business or same-country relative context preserves exact criteria: '+line,()=>{const value=qualifyHexNativeFeedCriteria(changed(line),own,fixture.sourceNow);assert.equal(value.endsWith(line),true)})
for(const carrier of ['html','plain'])test('relative eligibility in '+carrier+' alone still holds',()=>{assert.throws(()=>qualifyHexNativeFeedCriteria(changed(eligibility[0],carrier),own,fixture.sourceNow),held)})
test('registered exact relative-clause counterexample cannot certify configured India-zero or cleanup',async()=>{
 let reads=0,mutations=0
 await assert.rejects(createCatalogScraper(getScraperCatalog().find(row=>row.source==='hex')).run({requestIntervalMs:0,now:fixture.sourceNow,fetchImpl:async(url,init)=>{const packet=fixture.packets[reads++];assert.ok(packet,'No uncaptured read');assert.equal(url,packet.url);assert.deepEqual({method:init.method,redirect:init.redirect,credentials:init.credentials,headers:init.headers},packet.request);let body=Buffer.from(packet.bodyBase64,'base64');if(url===feed){const model=JSON.parse(body);model.jobs=model.jobs.map(row=>row.id===id?changed(eligibility[0]):row);body=Buffer.from(JSON.stringify(model));mutations++}return Object.defineProperties(new Response(body,{status:packet.status,headers:packet.headers}),{url:{value:packet.finalURL},redirected:{value:packet.redirected}})}}),held)
 assert.equal(reads,88);assert.equal(mutations,1)
})
