import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const propTigerModulePath = path.resolve(currentDir, '../../scraper/proptiger/script.js')

const loadCatalogModule = async () => {
  try {
    return await import('../../scraper/proptiger/catalog.js')
  } catch {
    assert.fail('Expected PropTiger catalog module at ../../scraper/proptiger/catalog.js')
  }
}

test('PropTiger catalog records the configured empty openings and general intake with unknown wider scope', async () => {
  const {
    PROPTIGER_CATALOG,
    default: defaultCatalog,
  } = await loadCatalogModule()

  assert.equal(defaultCatalog, PROPTIGER_CATALOG)
  assert.equal(PROPTIGER_CATALOG.source, 'proptiger')
  assert.equal(PROPTIGER_CATALOG.companyName, 'PropTiger')
  assert.equal(PROPTIGER_CATALOG.officialBrandName, 'PropTiger')
  assert.equal(PROPTIGER_CATALOG.adapter, 'script')
  assert.equal(PROPTIGER_CATALOG.homepageUrl, 'https://www.proptiger.com/')
  assert.equal(PROPTIGER_CATALOG.companyCareerPage, 'https://www.proptiger.com/careers')
  assert.equal(PROPTIGER_CATALOG.aboutPageUrl, 'https://www.proptiger.com/aboutus')
  assert.equal(PROPTIGER_CATALOG.companyDomain, 'proptiger.com')
  assert.equal(PROPTIGER_CATALOG.atsPlatform, 'official-current-careers-empty-model-general-intake-unqualified')
  assert.equal(PROPTIGER_CATALOG.countryFilter, 'India')
  assert.equal(
    PROPTIGER_CATALOG.paginationStrategy,
    'paired-careers-page-and-declared-programmes',
  )
  assert.equal(
    PROPTIGER_CATALOG.extractionStrategy,
    'reviewed-native-openings-and-general-intake',
  )
  assert.equal(PROPTIGER_CATALOG.parser, 'custom-script')
  assert.equal(PROPTIGER_CATALOG.normalizationProfile, 'engineering-default')
  assert.equal(
    PROPTIGER_CATALOG.officialReachOutFormAction,
    'https://www.proptiger.com/api/careers?type=right-opportunity',
  )
  assert.equal(PROPTIGER_CATALOG.verifiedOn, null)
  assert.equal(PROPTIGER_CATALOG.lastPublisherReviewOn, '2026-12-29')
  assert.equal(PROPTIGER_CATALOG.verifiedPublicJobCount, null)
  assert.equal(PROPTIGER_CATALOG.verifiedIndiaJobCount, null)
  assert.equal(PROPTIGER_CATALOG.verifiedInventoryStatus, 'discovery-only')
  assert.equal(PROPTIGER_CATALOG.lifecycleCleanupAllowed, false)
  assert.match(PROPTIGER_CATALOG.verifiedSurfaceSummary, /December 29, 2026/i)
  assert.match(PROPTIGER_CATALOG.verifiedSurfaceSummary, /There are currently no jobs available/i)
  assert.match(PROPTIGER_CATALOG.verifiedSurfaceSummary, /Wider India and company vacancy totals remain unknown/i)
  assert.equal(PROPTIGER_CATALOG.modulePath, propTigerModulePath)
  assert.match(PROPTIGER_CATALOG.dryRunFile, /proptiger[\\/]jobs\.json$/i)
})
