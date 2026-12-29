import assert from 'node:assert/strict'
import test from 'node:test'

import companyAliases from '../../scraper-support/providers/companyAliases.json' with { type: 'json' }
import { generateCompanyCoverageReport } from '../../scraper-support/providers/companyCoverage.js'
import { buildScrapers, getScraperCatalog } from '../../scraper-support/providers/index.js'

const SOURCE = 'metroglobalsolutioncenter'
const COMPANY = 'Metro Global Solution Center Pvt. Ltd.'
const JOBS_URL = 'https://www.metro-gsc.in/careers/jobs'

test('Metro Global Solution Center is registered against the verified first-party jobs surface without alias churn', () => {
  const provider = getScraperCatalog().find((item) => item.source === SOURCE)

  assert.ok(provider, 'Expected Metro Global Solution Center provider to be registered in customProviders.json')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyName, COMPANY)
  assert.equal(provider.companyCareerPage, JOBS_URL)
  assert.equal(provider.atsPlatform, 'official-company-careers')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.paginationStrategy, 'bounded-first-party-entry-and-offset-magsearch-api')
  assert.equal(
    provider.extractionStrategy,
    'verified-publisher-pages+terminal-access-evidence+declared-native-magresults-and-detail-pages',
  )
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.normalizationProfile, 'engineering-default')
  assert.equal(provider.companyDomain, 'metro-gsc.in')
  assert.equal(provider.verifiedInventoryStatus, 'coverage-gap')
  assert.equal(provider.observedHistoricalAkamaiStatus, 403)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.match(provider.modulePath, /metroglobalsolutioncenter[\\/]script\.js$/i)
  assert.equal(Object.prototype.hasOwnProperty.call(companyAliases, COMPANY), false)
})

test('Metro Global Solution Center matches company coverage directly from provider metadata', () => {
  const report = generateCompanyCoverageReport({
    csvText: `${COMPANY},\n`,
    catalog: getScraperCatalog(),
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [[COMPANY, SOURCE, COMPANY]],
  )
})

test('Metro Global Solution Center is runnable through the scraper provider catalog', () => {
  const scraper = buildScrapers().find((item) => item.name === SOURCE)

  assert.ok(scraper, 'Expected buildScrapers() to return the Metro Global Solution Center scraper')
  assert.equal(typeof scraper.run, 'function')
  assert.equal(scraper.provider.source, SOURCE)
  assert.equal(scraper.provider.companyCareerPage, JOBS_URL)
  assert.match(scraper.dryRunFile, /metroglobalsolutioncenter[\\/]jobs\.json$/i)
})
