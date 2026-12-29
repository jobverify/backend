import assert from 'node:assert/strict'
import test from 'node:test'

import { generateCompanyCoverageReport } from '../../scraper-support/providers/companyCoverage.js'
import { buildScrapers, getScraperCatalog } from '../../scraper-support/providers/index.js'

test('Wafer Space is registered with the declared ACL Digital India search and unknown employer scope', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'waferspace')

  assert.ok(provider, 'Expected Wafer Space provider to be registered in customProviders.json')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyName, 'Wafer Space')
  assert.equal(provider.companyCareerPage, 'https://waferspace.com/')
  assert.equal(provider.atsPlatform, 'official-acl-digital-india-job-search')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.paginationStrategy, 'exact-wafer-space-to-acl-and-declared-india-search')
  assert.equal(
    provider.extractionStrategy,
    'current-acl-digital-india-search-wafer-space-employer-scope-hold',
  )
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.normalizationProfile, 'engineering-default')
  assert.equal(provider.companyDomain, 'waferspace.com')
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.match(provider.modulePath, /waferspace[\\/]script\.js$/i)
})

test('Wafer Space matches company coverage directly from provider metadata', () => {
  const report = generateCompanyCoverageReport({
    csvText: 'Wafer Space\n',
    catalog: getScraperCatalog(),
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['Wafer Space', 'waferspace', 'Wafer Space']],
  )
})

test('Wafer Space is runnable through the scraper provider catalog', () => {
  const scraper = buildScrapers().find((item) => item.name === 'waferspace')

  assert.ok(scraper, 'Expected buildScrapers() to return the Wafer Space sentinel scraper')
  assert.equal(typeof scraper.run, 'function')
  assert.equal(scraper.provider.source, 'waferspace')
  assert.equal(scraper.provider.companyCareerPage, 'https://waferspace.com/')
  assert.match(scraper.dryRunFile, /waferspace[\\/]jobs\.json$/i)
})
