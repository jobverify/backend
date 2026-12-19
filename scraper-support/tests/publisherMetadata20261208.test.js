import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import * as d2c from '../../scraper/d2c/script.js'

const read=file=>JSON.parse(readFileSync(new URL(file,import.meta.url),'utf8').replace(/^\uFEFF/,''))
const histories=read('./fixtures/publisherMetadataBefore20261208.json')
const rows=read('../providers/customProviders.json')
for(const[source,history]of Object.entries(histories))test(source+' current metadata retains exact history and no pinned active verification or inventory count',()=>{
 const row=rows.find(value=>value.source===source)
 assert.ok(row);assert.deepEqual(row.legacyRecruitmentVerification,history.registry)
 assert.equal(row.verifiedOn,null);assert.equal(row.verifiedPublicJobCount,null);assert.equal(row.verifiedIndiaJobCount,null)
 assert.equal(row.requiresRuntimeVerification,true)
 for(const key of ['runtimeVerified','sourceScopeComplete','sourceListingComplete','lifecycleCleanupAllowed'])assert.equal(row[key],false)
 assert.equal(row.atsPlatform,history.registry.atsPlatform)
 assert.match(row.verifiedSurfaceSummary,/unqualified|unverified/i)
 if(source==='d2c'){
  const local=read('../../scraper/d2c/provider.json')
  assert.deepEqual(local.legacyRecruitmentVerification,history.localProvider)
  for(const key of ['verifiedOn','verifiedPublicJobCount','verifiedIndiaJobCount','requiresRuntimeVerification','runtimeVerified','sourceScopeComplete','sourceListingComplete','lifecycleCleanupAllowed'])assert.equal(local[key],row[key])
 }
})
test('D2C exports its July verification explicitly as history and leaves current verification unpinned',()=>{
 assert.equal(d2c.LEGACY_VERIFIED_AT,'2026-07-14');assert.equal(d2c.VERIFIED_AT,null)
})
