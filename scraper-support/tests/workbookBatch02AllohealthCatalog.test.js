import assert from 'node:assert/strict'
import test from 'node:test'

import { buildScrapers, getScraperCatalog } from '../providers/index.js'

test('Allo Health registers the official publisher with unresolved vacancy coverage', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'allohealth')
  const scraper = buildScrapers().find((item) => item.name === 'allohealth')

  assert.ok(provider)
  assert.ok(scraper)

  assert.equal(provider.companyName, 'Allo Health')
  assert.equal(provider.companyCareerPage, 'https://www.allohealth.com/')
  assert.equal(provider.teamFormUrl, 'https://airtable.com/app3JO79fwEz4srgJ/shrD53PpCm2BKq5O9')
  assert.equal(provider.companyDomain, 'allohealth.com')
  assert.equal(provider.atsPlatform, 'official-company-site-employer-profile')
  assert.equal(provider.paginationStrategy, 'homepage-about-and-linked-employer-profile')
  assert.equal(provider.extractionStrategy, 'company-and-reciprocal-employer-validation-with-vacancy-coverage-hold')
  assert.equal(provider.verifiedOn, null)
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.verifiedInventoryStatus, 'coverage-gap')
  assert.equal(provider.lastPublisherReviewOn, '2026-12-29')
  assert.equal(provider.sourceScopeComplete, false)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.match(provider.modulePath, /[\\/]allohealth[\\/]script\.js$/i)
  assert.match(provider.verifiedSurfaceSummary, /December 29, 2026/i)
  assert.match(provider.verifiedSurfaceSummary, /https:\/\/www\.allohealth\.com\/about/i)
  assert.match(provider.verifiedSurfaceSummary, /general team intake and employer profile/i)

  assert.equal(scraper.provider.modulePath, provider.modulePath)
})
