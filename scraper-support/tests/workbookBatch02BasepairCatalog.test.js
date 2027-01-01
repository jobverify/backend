import assert from 'node:assert/strict'
import test from 'node:test'

import { buildScrapers, getScraperCatalog } from '../providers/index.js'

test('Basepair registers the bound public Freshteam roster with unresolved worksites', () => {
  const provider = getScraperCatalog().find(item => item.source === 'basepair')
  const scraper = buildScrapers().find(item => item.name === 'basepair')

  assert.ok(provider)
  assert.ok(scraper)

  assert.equal(provider.companyName, 'Basepair')
  assert.equal(provider.companyCareerPage, 'https://www.basepairtech.com/careers/')
  assert.equal(provider.jobsBoardUrl, 'https://basepairtech.freshteam.com/jobs')
  assert.equal(provider.companyDomain, 'basepairtech.com')
  assert.equal(provider.atsPlatform, 'freshteam-public-widget')
  assert.equal(provider.paginationStrategy, 'paired-public-Freshteam-widget-and-portal-rosters')
  assert.equal(provider.extractionStrategy, 'employer-bound-widget+native-role-details-and-explicit-remote-worksites')
  assert.equal(provider.verifiedOn, '2026-12-30')
  assert.equal(provider.zeroResultPolicy, 'coverage-gap')
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.latestPublicInventoryCheck.publishedRecords, 3)
  assert.equal(provider.latestPublicInventoryCheck.verifiedIndiaRoles, 1)
  assert.equal(provider.latestPublicInventoryCheck.unresolvedWorksiteCount, 2)
  assert.match(provider.modulePath, new RegExp(`[\\\\/]${provider.source}[\\\\/]script\\.js$`, 'i'))

  assert.equal(scraper.provider.modulePath, provider.modulePath)
  assert.equal(scraper.provider.zeroResultPolicy, 'coverage-gap')
})
