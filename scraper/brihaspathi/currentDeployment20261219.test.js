import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-native-20261219.json.gz',import.meta.url))))
function replay(edit=(_url,body)=>body){const calls=[],counts=new Map();return{calls,fetchImpl:async(url,init)=>{
 calls.push(url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual')
 const index=counts.get(url)||0;counts.set(url,index+1);const rows=fixture.packets.filter(p=>p.url===url),p=rows[index]
 assert.ok(p,'Only retained current response '+url+' #'+index)
 return Object.defineProperty(new Response(edit(url,p.body),{status:p.status,headers:{'content-type':p.contentType}}),'url',{value:p.finalURL})
}}}
for(const registered of [false,true])test('Brihaspathi current exact deployment reconciles both current zero snapshots '+(registered?'through registration':'directly'),async()=>{
 const io=replay(),scraper=registered?createCatalogScraper(getScraperCatalog().find(p=>p.source==='brihaspathi')):{run}
 let native;const jobs=await scraper.run({fetchImpl:io.fetchImpl,requestIntervalMs:0,onNativeEvidence:value=>{native=value}}),e=readInventoryEvidence(jobs)
 assert.equal(jobs.length,0);assert.equal(e.status,'verified-empty');assert.equal(e.reportedTotal,0);assert.equal(e.listingComplete,true)
 assert.equal(io.calls.length,6);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
 assert.equal(native.sourceScopeComplete,false)
})
for(const kind of ['document','client'])test('Brihaspathi changed current '+kind+' remains rejected before unproven API acquisition',async()=>{
 const io=replay((url,body)=>kind==='document'&&url.endsWith('/careers')||kind==='client'&&url.endsWith('.js')?body+'/* unreviewed deployment */':body)
 await assert.rejects(run({fetchImpl:io.fetchImpl,requestIntervalMs:0}),/client|delegation/)
 assert.equal(io.calls.length,kind==='document'?1:2)
})
