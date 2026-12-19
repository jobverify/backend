import assert from 'node:assert/strict'
import test from 'node:test'

import companyAliases from '../providers/companyAliases.json' with { type: 'json' }
import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { buildScrapers, getScraperCatalog } from '../providers/index.js'

test('JuzGoDigital is registered with the current first-party general-intake inventory hold', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'juzgodigital')

  assert.ok(provider, 'Expected JuzGoDigital provider to be registered in customProviders.json')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyName, 'Juzgodigital Private Limited')
  assert.equal(provider.companyCareerPage, 'https://www.juzgodigital.com/')
  assert.equal(provider.atsPlatform, 'official-current-team-general-cv-intake-inventory-unavailable')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.paginationStrategy, 'active-own-home-and-team-general-cv-models-opening-closing')
  assert.equal(
    provider.extractionStrategy,
    'whole-current-own-team-model+general-hr-cv-compose-retained+vacancy-country-and-company-scope-unqualified',
  )
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.normalizationProfile, 'engineering-default')
  assert.equal(provider.companyDomain, 'juzgodigital.com')
  assert.equal(provider.verifiedOn, '2026-12-07')
  assert.match(provider.verifiedSurfaceSummary, /Verified on December 7, 2026/i)
  assert.match(provider.verifiedSurfaceSummary, /https:\/\/www\.juzgodigital\.com\/team\//)
  assert.match(provider.verifiedSurfaceSummary, /totals remain unknown/i)
  assert.match(provider.modulePath, /juzgodigital[\\/]script\.js$/i)
  assert.equal(Object.prototype.hasOwnProperty.call(companyAliases, 'Juzgodigital Private Limited'), false)
})

test('JuzGoDigital matches backlog coverage directly from provider metadata and is runnable via buildScrapers', () => {
  const report = generateCompanyCoverageReport({
    csvText: 'Juzgodigital Private Limited,\n',
    catalog: getScraperCatalog(),
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['Juzgodigital Private Limited', 'juzgodigital', 'Juzgodigital Private Limited']],
  )

  const scraper = buildScrapers().find((item) => item.name === 'juzgodigital')

  assert.ok(scraper, 'Expected buildScrapers() to return the JuzGoDigital scraper')
  assert.equal(typeof scraper.run, 'function')
  assert.equal(scraper.provider.source, 'juzgodigital')
  assert.equal(scraper.provider.companyCareerPage, 'https://www.juzgodigital.com/')
  assert.match(scraper.dryRunFile, /juzgodigital[\\/]jobs\.json$/i)
})
