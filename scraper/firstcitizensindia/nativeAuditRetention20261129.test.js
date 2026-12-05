import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {runCurrentFirstCitizensInventory} from './currentNative20261111.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const manifest=JSON.parse(readFileSync(new URL('./fixtures/manifest-20261111.json',import.meta.url),'utf8'))
const packets=new Map(manifest.receipts.map(packet=>[packet.requestedURL,{...packet,body:gunzipSync(readFileSync(new URL('./fixtures/'+packet.fixture,import.meta.url)))}]))

test('full reconciled native audit survives normalized count attachment and audit observer mutation',async()=>{
 let requests=0
 const jobs=await runCurrentFirstCitizensInventory({fetchImpl:async(url,init)=>{
  const packet=packets.get(url);assert.ok(packet,'exact captured native public graph');assert.equal(init.method,'GET');requests++
  return Object.defineProperty(new Response(packet.body,{headers:{'content-type':packet.headers['content-type']}}),'url',{value:url})
 },onAudit:audit=>{audit.nativeListingRecords.length=0;audit.receipts.length=0;audit.observedRecordCount=0;audit.lifecycleCleanupAllowed=true}})
 assert.equal(requests,22)
 const audit=jobs.nativeCollectionEvidence
 assert.equal(audit.nativeListingRecords.length,404);assert.equal(audit.receipts.length,22)
 assert.equal(audit.observedListingCount,404);assert.equal(audit.observedRecordCount,404);assert.equal(audit.observedVacancyCount,404)
 assert.equal(audit.exhaustiveNativeCountryInventory,true);assert.equal(audit.closingInventoryMatches,true)
 assert.equal(audit.lifecycleCleanupAllowed,false);assert.equal(audit.sourceScopeComplete,false)
 assert.equal(readSourceObservationEvidence(jobs,'firstcitizensindia').observedRecordCount,404)
})
