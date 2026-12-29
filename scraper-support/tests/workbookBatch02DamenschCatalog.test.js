import assert from 'node:assert/strict'
import test from 'node:test'

import { buildScrapers, getScraperCatalog } from '../providers/index.js'

test('DaMENSCH registers the current storefront and unknown vacancy coverage', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'damensch')
  const scraper = buildScrapers().find((item) => item.name === 'damensch')

  assert.ok(provider)
  assert.ok(scraper)

  assert.equal(provider.companyName, 'DaMENSCH')
  assert.equal(provider.companyCareerPage, 'https://www.damensch.com/about-us')
  assert.equal(provider.companyDomain, 'damensch.com')
  assert.equal(provider.atsPlatform, 'official-company-site-discovery-only')
  assert.equal(provider.paginationStrategy, 'verified-homepage-and-company-description')
  assert.equal(provider.extractionStrategy, 'current-canonical-storefront+structured-publisher+company-description')
  assert.equal(provider.verifiedOn, '2026-12-29')
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.verifiedInventoryStatus, 'coverage-gap')
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.match(provider.modulePath, /[\\/]damensch[\\/]script\.js$/i)
  assert.match(provider.verifiedSurfaceSummary, /https:\/\/www\.damensch\.com\/about-us/i)
  assert.match(provider.verifiedSurfaceSummary, /DaMENSCH Organization and LocalBusiness/i)

  assert.equal(scraper.provider.modulePath, provider.modulePath)
})
