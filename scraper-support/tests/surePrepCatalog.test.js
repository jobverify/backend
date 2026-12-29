import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { buildScrapers, getScraperCatalog, hydrateProviderCatalogEntry } from '../providers/index.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const modulePath = path.resolve(currentDir, '../../scraper/sureprep/script.js')

const loadCatalogModule = async () => {
  try {
    return await import('../../scraper/sureprep/catalog.js')
  } catch {
    assert.fail('Expected SurePrep catalog module at ../../scraper/sureprep/catalog.js')
  }
}

test('SurePrep local catalog records the declared Thomson Reuters Careers scope and unknown vacancy totals', async () => {
  const { default: catalog } = await loadCatalogModule()
  const provider = hydrateProviderCatalogEntry(catalog)

  assert.equal(provider.source, 'sureprep')
  assert.equal(provider.companyName, 'SurePrep')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyCareerPage, 'https://sureprep.com/')
  assert.equal(provider.companyDomain, 'sureprep.com')
  assert.equal(provider.homepageUrl, 'https://tax.thomsonreuters.com/en/sureprep')
  assert.equal(provider.loginUrl, 'https://production.sureprep.com/')
  assert.equal(provider.parentCareersUrl, 'https://www.thomsonreuters.com/en/careers')
  assert.equal(provider.atsPlatform, 'official-thomson-reuters-careers-handoff')
  assert.equal(provider.paginationStrategy, 'exact-sureprep-product-to-declared-thomson-reuters-careers')
  assert.equal(
    provider.extractionStrategy,
    'current-thomson-reuters-careers-sureprep-employer-scope-hold',
  )
  assert.equal(provider.verifiedOn, '2026-12-29')
  assert.equal(provider.modulePath, modulePath)
  assert.match(provider.verifiedSurfaceSummary, /Thomson Reuters group Careers/i)
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.match(provider.verifiedSurfaceSummary, /tax\.thomsonreuters\.com\/en\/sureprep/i)
})

test('SurePrep is registered consistently in the provider catalog and scraper registry', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'sureprep')

  assert.ok(provider, 'Expected SurePrep provider to be present in customProviders.json')
  assert.equal(provider.companyCareerPage, 'https://sureprep.com/')
  assert.equal(provider.homepageUrl, 'https://tax.thomsonreuters.com/en/sureprep')
  assert.equal(provider.loginUrl, 'https://production.sureprep.com/')
  assert.equal(provider.parentCareersUrl, 'https://www.thomsonreuters.com/en/careers')
  assert.equal(provider.companyDomain, 'sureprep.com')

  const scraper = buildScrapers().find((item) => item.name === 'sureprep')
  assert.ok(scraper, 'Expected buildScrapers() to return the SurePrep scraper')
  assert.equal(scraper.provider.source, 'sureprep')
  assert.match(scraper.dryRunFile, /sureprep[\\/]jobs\.json$/i)
})
