import assert from 'node:assert/strict'
import test from 'node:test'

import companyAliases from '../providers/companyAliases.json' with { type: 'json' }
import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { buildScrapers, getScraperCatalog } from '../providers/index.js'

test('Brysa registers the verified native tenant and India scope without aliases', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'brysa')

  assert.ok(provider, 'Expected Brysa provider to be registered in customProviders.json')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyName, 'Brysa')
  assert.equal(provider.homepageUrl, 'https://brysa.ai/')
  assert.equal(provider.companyCareerPage, 'https://null.zohorecruit.eu/jobs/Careers')
  assert.equal(provider.officialBrandName, 'Brysa Limited')
  assert.equal(provider.atsPlatform, 'verified-Brysa-Limited-public-Zoho-board')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.paginationStrategy, 'complete-current-native-array+matching-closing-census')
  assert.equal(
    provider.extractionStrategy,
    'current-native-employer+declared-corporate-redirect+full-typed-role-details',
  )
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.normalizationProfile, 'engineering-default')
  assert.equal(provider.companyDomain, 'brysa.ai')
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.equal(provider.verifiedOn, '2026-12-29')
  assert.match(provider.modulePath, /brysa[\\/]script\.js$/i)
  assert.equal(Object.prototype.hasOwnProperty.call(companyAliases, 'Brysa'), false)
})

test('Brysa resolves from provider metadata and stays runnable through the scraper catalog', () => {
  const report = generateCompanyCoverageReport({
    csvText: 'brysa,\n',
    catalog: getScraperCatalog(),
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['brysa', 'brysa', 'Brysa']],
  )

  const scraper = buildScrapers().find((item) => item.name === 'brysa')

  assert.ok(scraper, 'Expected buildScrapers() to return the Brysa native scraper')
  assert.equal(typeof scraper.run, 'function')
  assert.equal(scraper.provider.source, 'brysa')
  assert.equal(scraper.provider.companyCareerPage, 'https://null.zohorecruit.eu/jobs/Careers')
  assert.match(scraper.dryRunFile, /brysa[\\/]jobs\.json$/i)
})
