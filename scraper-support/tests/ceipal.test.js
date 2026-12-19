import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readInventoryEvidence} from '../utils/inventoryEvidence.js'
import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { hydrateProviderCatalogEntry } from '../providers/index.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const modulePath = path.resolve(currentDir, '../../scraper/ceipal/script.js')

const loadCatalog = async () => {
  try {
    return await import('../../scraper/ceipal/catalog.js')
  } catch {
    assert.fail('Expected Ceipal catalog module at ../../scraper/ceipal/catalog.js')
  }
}

const loadScript = async () => {
  try {
    return await import('../../scraper/ceipal/script.js')
  } catch {
    assert.fail('Expected Ceipal scraper module at ../../scraper/ceipal/script.js')
  }
}

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('../../scraper/ceipal/fixtures/current-contract-20261206.json.gz',import.meta.url))))
const replay=(opening=fixture.openings)=>({requestIntervalMs:0,fetchText:async url=>{
  const value={'https://www.ceipal.com/current-opening':opening,'https://www.ceipal.com/careers':fixture.careers,'https://www.ceipal.com/contact':fixture.contact}[url]
  assert.ok(value,'Only current declared public surfaces');return value
}})

test('Ceipal local catalog captures the first-party current-opening page and mailto application handoff', async () => {
  const { CEIPAL_CATALOG, default: defaultCatalog } = await loadCatalog()
  const provider = hydrateProviderCatalogEntry(CEIPAL_CATALOG)
  const report = generateCompanyCoverageReport({
    csvText: 'Ceipal\n',
    catalog: [provider],
  })

  assert.equal(defaultCatalog, CEIPAL_CATALOG)
  assert.equal(provider.source, 'ceipal')
  assert.equal(provider.companyName, 'Ceipal')
  assert.equal(provider.officialBrandName, 'CEIPAL')
  assert.equal(provider.companyCareerPage, 'https://www.ceipal.com/current-opening')
  assert.equal(provider.officialCareersLandingUrl, 'https://www.ceipal.com/careers')
  assert.equal(provider.companyDomain, 'ceipal.com')
  assert.equal(provider.atsPlatform, 'first-party-current-opening-page')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.paginationStrategy, 'current-careers-handoff-native-opening-and-stable-closing')
  assert.equal(
    provider.extractionStrategy,
    'active-native-role-sections+full-description+declared-mailto+current-office-country-corroboration',
  )
  assert.equal(provider.verifiedOn, '2026-12-06')
  assert.equal(provider.modulePath, modulePath)
  assert.match(provider.dryRunFile, /ceipal[\\/]jobs\.json$/i)
  assert.match(provider.verifiedSurfaceSummary, /Enterprise Business Development Representative/i)
  assert.match(provider.verifiedSurfaceSummary, /apply@ceipal\.com/i)
  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
})

test('Ceipal extracts complete current sections and preserves explicit role-country provenance',async()=>{
 const ceipal=await loadScript()
 assert.equal(ceipal.hasOfficialCareersSignal(fixture.openings),true)
 const native=ceipal.extractOpenings(fixture.openings)
 assert.equal(native.length,1);assert.equal(native[0].country,null)
 assert.match(native[0].jobDescription,/College degree required/)
 const india=fixture.openings.replace('Rochester, NY','Hyderabad, India')
 const jobs=await ceipal.createCeipalScraper().run({...replay(india),now:()=> '2026-12-06T00:00:00Z'})
 assert.equal(jobs.length,1);assert.equal(jobs[0].country,'India');assert.equal(jobs[0].sourceNativeCountry,'India')
 assert.equal(jobs[0].source,'ceipal');assert.equal(jobs[0].link,'mailto:apply@ceipal.com')
})

test('Ceipal verifies the current foreign inventory and rejects unrelated empty HTML',async()=>{
 const ceipal=await loadScript(),jobs=await ceipal.run(replay())
 assert.equal(jobs.length,0);assert.equal(readInventoryEvidence(jobs).reportedTotal,1)
 assert.equal(jobs.nativeCollectionEvidence.records[0].country,'United States')
 assert.equal(jobs.nativeCollectionEvidence.records[0].sourceNativeCountry,null)
 await assert.rejects(ceipal.run({...replay(),fetchText:async()=>'<html><body><h1>Unexpected</h1></body></html>'}),/identity/i)
})
