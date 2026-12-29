import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildScrapers,
  getScraperCatalog,
} from '../providers/index.js'

test('getScraperCatalog includes Neeyamo as a Drupal openings custom script provider with verified India metadata', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'neeyamo')

  assert.ok(provider)
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyName, 'Neeyamo')
  assert.match(provider.modulePath, /neeyamo[\\/]script\.js$/i)
  assert.equal(provider.companyCareerPage, 'https://www.neeyamo.com/careers')
  assert.equal(provider.companyDomain, 'neeyamo.com')
  assert.equal(provider.atsPlatform, 'drupal-openings')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.paginationStrategy, 'first-party-careers-roster-with-closing-reconciliation')
  assert.equal(provider.extractionStrategy, 'active-drupal-role-cards+explicit-country+matched-public-role-detail')
  assert.equal(provider.observedNativeRoleCount, 6)
  assert.equal(provider.observedIndiaCardCount, 1)
  assert.equal(provider.verifiedInventoryStatus, 'coverage-gap')
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.normalizationProfile, 'engineering-default')
})

test('buildScrapers exposes a runnable Neeyamo scraper without changing the runner contract', () => {
  const scraper = buildScrapers().find((item) => item.name === 'neeyamo')

  assert.ok(scraper)
  assert.equal(typeof scraper.run, 'function')
  assert.match(scraper.dryRunFile, /neeyamo[\\/]jobs\.json$/)
  assert.equal(scraper.provider.source, 'neeyamo')
  assert.equal(scraper.provider.adapter, 'script')
  assert.match(scraper.provider.modulePath, /neeyamo[\\/]script\.js$/i)
  assert.equal(scraper.provider.atsPlatform, 'drupal-openings')
  assert.equal(scraper.provider.countryFilter, 'India')
  assert.equal(scraper.provider.paginationStrategy, 'first-party-careers-roster-with-closing-reconciliation')
  assert.equal(scraper.provider.extractionStrategy, 'active-drupal-role-cards+explicit-country+matched-public-role-detail')
  assert.equal(scraper.provider.parser, 'custom-script')
  assert.equal(scraper.provider.companyCareerPage, 'https://www.neeyamo.com/careers')
})
