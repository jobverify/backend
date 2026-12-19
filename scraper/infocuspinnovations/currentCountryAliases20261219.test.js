import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {writtenWorksiteCountries} from './currentWrittenCountry20261219.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const countries=value=>writtenWorksiteCountries({name:value})
for(const [value,country]of[
 ['US','United States'],['USA','United States'],['U.S.','United States'],['U.S.A.','United States'],
 ['UK','United Kingdom'],['GB','United Kingdom'],['U.K.','United Kingdom'],['G.B.','United Kingdom'],
 ['UAE','United Arab Emirates'],['U.A.E.','United Arab Emirates'],
 ['London, U.K.','United Kingdom'],['Dubai, U.A.E.','United Arab Emirates'],['New York, ＵＳ','United States'],
 ['London (ｕ．ｋ．)','United Kingdom'],['Dubai / u.a.e.','United Arab Emirates'],['London; uk','United Kingdom'],
 ['New York, USA.','United States'],['London-GB','United Kingdom'],['Location: U.S.A.','United States'],
])test('InfoCusp written alias is explicit country evidence: '+value,()=>assert.deepEqual(countries(value),[country]))

for(const value of['us','Us','work with us','Contact US','UK Nagar','U.K. Nagar','US Colony','UAE Nagar','AUS','USAble',
 'CA','GA','AS','Pune, CA','Japan Nagar','Canada Colony','New Zealand Road','Focus','UKNagar','U.S.A.Nagar'])
 test('InfoCusp aliases do not infer country from ordinary words or state codes: '+value,()=>assert.deepEqual(countries(value),[]))
for(const value of['Tokyo, Japan','Tokyo-Japan','Tokyo. Japan','Tokyo（Ｊａｐａｎ）'])
 test('InfoCusp alias support preserves full written country components: '+value,()=>assert.deepEqual(countries(value),['Japan']))
test('InfoCusp aliases retain original field boundaries and deduplicate canonical countries',()=>{
 assert.deepEqual(writtenWorksiteCountries({name:'London, U.K.',description:'Dubai, U.A.E.',address:{addressCountry:'IN',addressLocality:'New York, ＵＳ',addressRegion:'US'}}),['United Kingdom','United Arab Emirates','United States'])
})

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/publisher-20261219.json.gz',import.meta.url))))
const original=fixture.originals.map(p=>Buffer.from(p.bodyBase64,'base64').toString()),target='218338000001408192'
const doc=readNativeDocument(original[1],{sourceRanges:true}),card=doc.nodes(n=>(n.attrs.class??'').split(/\s+/).includes('job-card'))[0]
assert.ok(card);const oldLocation=card.attrs['data-locations'],cardHTML=original[1].slice(card.sourceStart,card.sourceEnd)
const board=readNativeDocument(original[2],{sourceRanges:true}),carrier=board.nodes(n=>n.tag==='input'&&n.attrs.id==='jobs')[0]
const otherIndia=['218338000002136301','218338000001733363','218338000001995189','218338000002233047','218338000001027012']
const escape=value=>value.replaceAll('&','&amp;').replaceAll('"','&#34;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll("'",'&#39;')
const provider=getScraperCatalog().find(p=>p.source==='infocuspinnovations')
for(const location of['London, U.K.','Dubai, U.A.E.','New York, ＵＳ'])test('InfoCusp registered matching native and first-party alias holds only target: '+location,async()=>{
 const careers=original[1].slice(0,card.sourceStart)+cardHTML.replaceAll(oldLocation,location)+original[1].slice(card.sourceEnd)
 const rows=JSON.parse(carrier.attrs.value);assert.equal(rows[0].id,target);rows[0].Location=[location];assert.equal(rows[0].Country,'India')
 const open=original[2].slice(carrier.sourceStart,carrier.sourceOpenEnd).replace(/value="[^"]*"/,()=>`value="${escape(JSON.stringify(rows))}"`)
 const native=original[2].slice(0,carrier.sourceStart)+open+original[2].slice(carrier.sourceOpenEnd)
 let reads=0;const jobs=await createCatalogScraper(provider).run({requestIntervalMs:0,fetchImpl:async(url,init)=>{
  const index=reads++%4,p=fixture.originals[index];assert.ok(reads<=8);assert.equal(url,p.url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
  return Object.defineProperty(new Response(index===1?careers:index===2?native:original[index],{status:p.status,headers:p.headers}),'url',{value:p.finalUrl})
 }})
 assert.equal(reads,8);assert.deepEqual(jobs.map(j=>j.jobId),otherIndia);assert.ok(jobs.every(j=>j.sourceDetailComplete&&j.country==='India'))
 const audit=jobs.nativeCollectionEvidence;assert.equal(audit.heldRecords.length,1);assert.equal(audit.heldRecords[0].jobId,target);assert.ok(audit.heldRecords[0].holds.includes('native-country-conflicts-with-written-worksite'))
 assert.deepEqual(audit.heldRecords[0].nativeRecord.Location,[location]);assert.equal(audit.heldRecords[0].card.location,location);assert.equal(audit.foreignRecords.length,1);assert.equal(audit.observedRecordCount,7);assert.equal(audit.fullNativeModelClosingEqual,true)
 for(const phase of[audit.opening,audit.closing]){assert.equal(phase.originals.length,4);assert.equal(phase.originals[1].body,careers);assert.equal(phase.originals[2].body,native);assert.equal(phase.originals[0].body,original[0]);assert.equal(phase.originals[3].body,original[3]);assert.deepEqual(phase.native.models.jobs.find(r=>r.id===target).Location,[location])}
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(audit.companyIndiaTotal,null);assert.equal(audit.companyGlobalTotal,null);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
