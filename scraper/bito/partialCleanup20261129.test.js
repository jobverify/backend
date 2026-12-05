import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createBitoNativeInventory} from './nativeInventory.js'
import {getScraperCatalog,createCatalogScraper} from '../../scraper-support/providers/index.js'
import {readInventoryEvidence,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-native-20261129.json.gz',import.meta.url))))
for(const registered of[false,true])test('Bito '+(registered?'registered':'native')+' incomplete empty result retains explicit lifecycle prohibition',async t=>{
 t.mock.method(globalThis,'fetch',async()=>{throw Error('The genuine offline replay permits no network')})
 let at=0,audit
 const source=registered?createCatalogScraper(getScraperCatalog().find(value=>value.source==='bito')):createBitoNativeInventory()
 const jobs=await source.run({requestIntervalMs:0,now:()=>fixture.observedAt,onAudit:value=>{audit=value},fetchPage:async(url,init)=>{
  const packet=fixture.packets[at++];assert.ok(packet);assert.equal(url,packet.url);assert.equal(init.method,'GET')
  return{status:packet.status,url:packet.finalUrl,contentType:packet.contentType,body:packet.body}
 }})
 assert.equal(at,12);assert.equal(jobs.length,0);assert.equal(audit.nativeTotal,1)
 assert.deepEqual(audit.roleDocuments[0].workCountries,['US']);assert.deepEqual(audit.roleDocuments[0].structuredCountries,['IN'])
 const inventory=readInventoryEvidence(jobs)
 assert.equal(inventory.status,'discovery-only');assert.equal(inventory.listingComplete,false);assert.equal(inventory.reportedTotal,null)
 assert.equal(inventory.lifecycleCleanupAllowed,false);assert.equal(sourceLifecycleCleanupForbidden(jobs),true)
})
