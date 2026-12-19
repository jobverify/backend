import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {METRICSTREAM_CATALOG} from '../../scraper/metricstream/catalog.js'
const previous=JSON.parse(fs.readFileSync(new URL('./fixtures/nativeListingsMetadataBefore20261208.json',import.meta.url),'utf8'))
const registry=JSON.parse(fs.readFileSync(new URL('../providers/customProviders.json',import.meta.url),'utf8').replace(/^\uFEFF/,''))

for(const source of ['logicfruittechnologies','metricstream'])test(source+' active catalog cannot claim historical vacancy verification as current',()=>{
  const row=registry.find(row=>row.source===source)
  assert.equal(row.verifiedOn,null);assert.equal(row.runtimeVerified,false);assert.equal(row.requiresRuntimeVerification,true)
  assert.equal(row.sourceScopeComplete,false);assert.equal(row.sourceListingComplete,false);assert.equal(row.lifecycleCleanupAllowed,false)
  assert.equal(row.verifiedPublicJobCount,null);assert.equal(row.verifiedIndiaJobCount,null)
  assert.deepEqual(row.legacyRecruitmentVerification,previous.registered[source])
})

test('MetricStream registered metadata retains no active expired LinkedIn sample or historical India-subset count',()=>{
  const row=registry.find(row=>row.source==='metricstream')
  assert.equal(row.verifiedSampleJobUrl,null);assert.equal(row.verifiedObservedIndiaSubsetCount,null)
  assert.equal(row.verifiedObservedEmployerFeedCardCount,null)
  assert.equal(row.legacyRecruitmentVerification.verifiedObservedIndiaSubsetCount,1)
})

test('MetricStream local catalog preserves its history while exposing unresolved current recruitment scope',()=>{
  assert.equal(METRICSTREAM_CATALOG.verifiedOn,null);assert.equal(METRICSTREAM_CATALOG.runtimeVerified,false)
  assert.equal(METRICSTREAM_CATALOG.requiresRuntimeVerification,true);assert.equal(METRICSTREAM_CATALOG.sourceScopeComplete,false)
  assert.equal(METRICSTREAM_CATALOG.verifiedSampleJobUrl,null);assert.equal(METRICSTREAM_CATALOG.verifiedObservedIndiaSubsetCount,null)
  assert.equal(METRICSTREAM_CATALOG.verifiedObservedEmployerFeedCardCount,null)
  assert.deepEqual(METRICSTREAM_CATALOG.legacyRecruitmentVerification,previous.metricstreamLocal)
})
