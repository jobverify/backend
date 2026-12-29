import assert from 'node:assert/strict'
import test from 'node:test'

import { generateCompanyCoverageReport } from '../../scraper-support/providers/companyCoverage.js'
import { buildScrapers, getScraperCatalog } from '../../scraper-support/providers/index.js'

test('the Infinite catalog identifies the current featured public route without historical inventory counts', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'infinitecomputersolutions')

  assert.ok(provider)
  assert.equal(provider.companyName, 'Infinite Computer Solutions')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.atsPlatform, 'brassring-public-search-api-location-filter')
  assert.equal(provider.companyCareerPage, 'https://www.infinite.com/careers')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.companyDomain, 'infinite.com')
  assert.equal(
    provider.searchResultsUrl,
    'https://careers.infinite.com/TGNewUI/Search/Home/Home?partnerid=26656&siteid=5008',
  )
  assert.equal(
    provider.searchApiUrl,
    undefined,
  )
  assert.equal(
    provider.paginationStrategy,
    'paired-public-featured-roster-and-own-role-details',
  )
  assert.equal(
    provider.extractionStrategy,
    'current-official-careers+public-featured-board+own-role-explicit-worksite',
  )
  assert.equal(provider.verifiedOn, '2026-12-29')
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.verifiedInventoryStatus, 'coverage-gap')
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.match(provider.verifiedSurfaceSummary, /ten featured postings/i)
  assert.match(provider.modulePath, /infinitecomputersolutions[\\/]script\.js$/i)
})

test('buildScrapers and company coverage resolve Infinite Computer Solutions without aliases', () => {
  const scraper = buildScrapers().find((item) => item.name === 'infinitecomputersolutions')

  assert.ok(scraper)
  assert.equal(typeof scraper.run, 'function')
  assert.match(scraper.dryRunFile, /infinitecomputersolutions[\\/]jobs\.json$/i)
  assert.equal(scraper.provider.source, 'infinitecomputersolutions')

  const report = generateCompanyCoverageReport({
    csvText: 'Infinite Computer Solutions,\n',
    catalog: getScraperCatalog(),
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['Infinite Computer Solutions', 'infinitecomputersolutions', 'Infinite Computer Solutions']],
  )
})
