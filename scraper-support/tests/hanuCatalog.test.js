import assert from 'node:assert/strict'
import test from 'node:test'

import companyAliases from '../providers/companyAliases.json' with { type: 'json' }
import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { buildScrapers, getScraperCatalog } from '../providers/index.js'

test('Hanu is registered with the declared Insight India recruiting scope and unknown Hanu inventory', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'hanu')

  assert.ok(provider, 'Expected Hanu provider to be registered in customProviders.json')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyName, 'Hanu')
  assert.equal(provider.companyCareerPage, 'https://www.hanu.com/')
  assert.equal(provider.atsPlatform, 'official-insight-careers')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.paginationStrategy, 'exact-hanu-insight-handoff-and-declared-india-careers')
  assert.equal(
    provider.extractionStrategy,
    'current-insight-recruiting-publisher-hanu-employer-scope-hold',
  )
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.normalizationProfile, 'engineering-default')
  assert.equal(provider.companyDomain, 'hanu.com')
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.match(provider.modulePath, /hanu[\\/]script\.js$/i)
  assert.equal(Object.prototype.hasOwnProperty.call(companyAliases, 'Hanu'), false)
})

test('Hanu matches company coverage directly from provider metadata and is runnable through the provider catalog', () => {
  const report = generateCompanyCoverageReport({
    csvText: 'Hanu,\n',
    catalog: getScraperCatalog(),
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['Hanu', 'hanu', 'Hanu']],
  )

  const scraper = buildScrapers().find((item) => item.name === 'hanu')

  assert.ok(scraper, 'Expected buildScrapers() to return the Hanu scraper')
  assert.equal(typeof scraper.run, 'function')
  assert.equal(scraper.provider.source, 'hanu')
  assert.equal(scraper.provider.companyCareerPage, 'https://www.hanu.com/')
  assert.match(scraper.dryRunFile, /hanu[\\/]jobs\.json$/i)
})
