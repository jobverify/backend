import assert from 'node:assert/strict'
import test from 'node:test'

import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { buildScrapers, getScraperCatalog } from '../providers/index.js'

test('getScraperCatalog resolves BPL Group to the scoped BPL Limited corporate publisher', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'bplgroup')

  assert.ok(provider)
  assert.equal(provider.companyName, 'BPL Group')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.atsPlatform, 'official-corporate-publisher-without-recruitment-handoff')
  assert.equal(provider.companyCareerPage, 'https://bpllimited.com/')
  assert.equal(provider.companyDomain, 'bpllimited.com')
  assert.equal(provider.officialRetailHomepageUrl, 'https://www.bpl.in/')
  assert.equal(provider.verifiedEmployerLegalName, 'BPL Limited')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.paginationStrategy, 'registered-bpl-limited-homepage-only')
  assert.equal(provider.extractionStrategy, 'bounded-corporate-identity-and-owned-recruitment-declarations')
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.equal(provider.verifiedInventoryStatus, 'coverage-gap')
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.equal(provider.parser, 'custom-script')
  assert.match(provider.modulePath, /bplgroup[\\/]script\.js$/i)
})

test('buildScrapers and company coverage resolve BPL Group without aliases', () => {
  const scraper = buildScrapers().find((item) => item.name === 'bplgroup')

  assert.ok(scraper)
  assert.equal(typeof scraper.run, 'function')
  assert.match(scraper.dryRunFile, /bplgroup[\\/]jobs\.json$/i)
  assert.equal(scraper.provider.source, 'bplgroup')

  const report = generateCompanyCoverageReport({
    csvText: 'BPL Group,\n',
    catalog: getScraperCatalog(),
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
})
