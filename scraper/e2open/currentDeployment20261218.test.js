import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {createCatalogScraper,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
const current=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data-20261113/current-deployment-20261218.json.gz',import.meta.url))))
for(const p of current.packets){const bytes=Buffer.from(p.bodyBase64,'base64');assert.equal(bytes.length,p.bodyBytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),p.bodySHA256)}
const packets=new Map([...new Set(current.packets.map(p=>p.requestedURL))].map(url=>[url,current.packets.filter(p=>p.requestedURL===url)]))
const careers='https://www.e2open.com/company/careers/',jobsPage='https://www.e2open.com/jobs/',client='https://www.e2open.com/sb/e2open-js.v172.js'
async function replay(change=(text)=>text){const calls=[],seen=new Map(),scraper=createCatalogScraper(getScraperCatalog().find(row=>row.source==='e2open'));const jobs=await scraper.run({now:()=>current.capturedAt,fetchText:async url=>{calls.push(url);const index=seen.get(url)??0;seen.set(url,index+1);assert.ok(packets.get(url)?.[index],url);return change(Buffer.from(packets.get(url)[index].bodyBase64,'base64').toString(),url,index)}});return{jobs,calls}}
test('current v172 publisher uses the byte-identical reviewed Greenhouse client without inventing vacancies',async()=>{
 const {jobs,calls}=await replay();assert.equal(jobs.length,0);assert.equal(calls.filter(url=>url===client).length,2)
 const audit=jobs.nativeCollectionEvidence;assert.equal(audit.currentClient.url,client);assert.equal(audit.observedRecordCount,1);assert.equal(audit.observations[0].vacancy,false)
 assert.equal(audit.observations[0].fullNativeCriteriaVisible,true);assert.equal(audit.observations[0].activeApplication,true)
 assert.equal(readInventoryEvidence(jobs).listingComplete,false);assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed,false)
})
for(const kind of ['mixed','inert','unreviewed','closing'])test('v172 rejects '+kind+' publisher/client deployment',async()=>{
 await assert.rejects(replay((html,url,index)=>kind==='mixed'&&url===careers?html.replaceAll('e2open-js.v172.js','e2open-js.v170.js'):kind==='inert'&&url===jobsPage?html.replace(/<script\b[^>]*src="\/sb\/e2open-js\.v172\.js"[^>]*><\/script>/,m=>'<template>'+m+'</template>'):kind==='unreviewed'&&url===client?html+';/* changed */':kind==='closing'&&url===jobsPage&&index===1?html.replaceAll('e2open-js.v172.js','e2open-js.v170.js'):html),/handoff|client|program/)
})
