import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data-20261218/current-native.json.gz',import.meta.url))))
const replay=change=>{const pages=structuredClone(fixture),calls=[];return{calls,fetchPage:async(url,init)=>{const i=pages.findIndex(p=>p.requestedUrl===url&&p.method===(init.method??'GET')&&p.requestBody===(init.body??null));assert.ok(i>=0,'Uncaptured native request '+url);const page=pages.splice(i,1)[0];calls.push(page);change?.(page,calls);return page}}}
test('all current46observations remain discovery-only without inventing India or zero evidence',async()=>{
 const io=replay(),jobs=await run(io),audit=jobs.nativeCollectionEvidence,evidence=readInventoryEvidence(jobs)
 assert.equal(io.calls.length,61);assert.equal(jobs.length,0);assert.equal(audit.observations.length,46);assert.equal(audit.closingRecords.length,46);assert.ok(audit.observations.every(row=>row.listingRecord&&row.detailRecord));assert.equal(evidence.status,'discovery-only');assert.equal(evidence.listingComplete,false);assert.equal(evidence.lifecycleCleanupAllowed,false);assert.equal(evidence.indiaFacetCount,null);assert.equal(audit.companyIndiaTotal,null);assert.ok(audit.reasons.includes('app-router-company-scope-unqualified'))
})
test('registered current source uses the reviewed source reader and keeps the46-row zero-output run partial',async()=>{
 const provider=getScraperCatalog().find(row=>row.source==='licious'),io=replay(),jobs=await createCatalogScraper(provider).run(io)
 assert.equal(provider.verifiedOn,null);assert.equal(provider.lifecycleCleanupAllowed,false);assert.equal(io.calls.length,61);assert.equal(readInventoryEvidence(jobs).status,'discovery-only');assert.equal(jobs.nativeCollectionEvidence.observedRecordCount,46)
})
for(const name of['careers.js','encoder.js'])test('closing changed '+name+' cannot silently retain current native observations',async()=>{
 let reads=0;const io=replay(p=>{if(p.requestedUrl.endsWith('/'+name)&&++reads===2)p.body+=';unknownClosingRenderer=true'})
 await assert.rejects(run(io),/closing native renderer changed/)
})
