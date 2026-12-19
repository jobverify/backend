import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {writtenWorksiteCountries} from './currentWrittenCountry20261219.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'

const countries=value=>writtenWorksiteCountries({address:{'@type':'PostalAddress',addressCountry:'IN',addressLocality:value}})
for(const value of[
 'Tokyo. Japan','Tokyo-Japan','Tokyo‐Japan','Tokyo‑Japan','Tokyo–Japan','Tokyo—Japan',
 'Tokyo!Japan','Tokyo?Japan','Tokyo#Japan','Tokyo+Japan','Tokyo_Japan','Tokyo [Japan]',
 'Tokyo／Japan','Tokyo，Japan','Tokyo。Japan','Tokyo Japan','Tokyo Ｊａｐａｎ','Tokyo.  \t Japan',
])test('explicit complete country survives worksite delimiter '+value,()=>assert.deepEqual(countries(value),['Japan']))
for(const[value,country]of[
 ['London.United Kingdom','United Kingdom'],['Toronto-Canada','Canada'],['Paris France','France'],
 ['Sydney+Australia','Australia'],['Berlin/Germany','Germany'],['Tiruppur. India','India'],
])test('country boundaries apply beyond the reported country: '+value,()=>assert.deepEqual(countries(value),[country]))
for(const value of[
 'Tokyo','Japan Nagar','New Zealand Road','Georgia Colony','Indianapolis','Japantown','Japanese Quarter',
 'TokyoJapanese','NewZealandRoad','Tokyo, Japanese Quarter','Japan Industrial Estate','Canada Colony',
])test('ordinary worksite words are not country components: '+value,()=>assert.deepEqual(countries(value),[]))
test('multi-component written countries retain all full labels',()=>assert.deepEqual(countries('India / Tokyo.Japan / Toronto-Canada'),['India','Japan','Canada']))
test('line-separated country components retain both complete names',()=>assert.deepEqual(countries('Japan\nCanada'),['Japan','Canada']))
test('typed country alone is not mistaken for contradictory written evidence',()=>assert.deepEqual(writtenWorksiteCountries({address:{addressCountry:'IN',addressLocality:'Tokyo',addressRegion:'Tamil Nadu'}}),[]))

const root='https://zeoncharging.com/',BDE=root+'careers/business-development-executive-bde-186007'
const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-registered-20261219.json.gz',import.meta.url))))
for(const locality of['Tokyo. Japan','Tokyo-Japan'])test('registered written-country contradiction holds only BDE: '+locality,async()=>{
 let reads=0,mutations=0
 const provider=getScraperCatalog().find(p=>p.source==='zeoncharging')
 const jobs=await createCatalogScraper(provider).run({requestIntervalMs:0,fetchImpl:async(url,init)=>{
  const packet=capture.packets[reads++];assert.ok(packet);assert.equal(url,packet.url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
  let html=Buffer.from(packet.bodyBase64,'base64').toString()
  if(url===BDE)html=html.replace(/(<script\b[^>]*type="application\/ld\+json"[^>]*>)([\s\S]*?)(<\/script>)/g,(whole,start,json,end)=>{
   const value=JSON.parse(json);for(const row of[value].flat())if(row['@type']==='JobPosting'){row.jobLocation[0].address.addressLocality=locality;mutations++}return start+JSON.stringify(value)+end
  })
  return Object.defineProperty(new Response(html,{status:packet.status,headers:packet.headers}),'url',{value:packet.finalUrl})
 }})
 assert.equal(reads,36);assert.equal(mutations,2);assert.deepEqual(jobs.map(j=>j.nativeId),['186005','186006','186003'])
 const audit=jobs.nativeCollectionEvidence;assert.equal(audit.observedOriginals.length,36);assert.equal(audit.heldRecords.length,1)
 const held=audit.heldRecords[0];assert.equal(held.nativeId,'186007');assert.equal(held.originalSchema.jobLocation[0].address.addressLocality,locality);assert.equal(held.originalSchema.jobLocation[0].address.addressCountry,'IN');assert.deepEqual(held.nativeWrittenWorksiteCountries,['Japan'])
 assert.equal(audit.publicInventoryComplete,false);assert.equal(audit.sourceScopeComplete,false);assert.equal(audit.companyGlobalTotal,null);assert.equal(audit.companyIndiaTotal,null);assert.equal(sourceLifecycleCleanupForbidden(jobs),true);assert.equal(readInventoryEvidence(jobs).status,'coverage-gap')
 for(const job of jobs){assert.equal(job.sourceDetailComplete,true);assert.equal(job.country,'India');assert.equal(job.publicInventoryComplete,false);assert.equal(job.lifecycleCleanupAllowed,false)}
})
