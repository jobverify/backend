import assert from 'node:assert/strict'
import test from 'node:test'

import companyAliases from '../../scraper-support/providers/companyAliases.json' with { type: 'json' }
import { generateCompanyCoverageReport } from '../../scraper-support/providers/companyCoverage.js'
import { buildScrapers, getScraperCatalog } from '../../scraper-support/providers/index.js'

const SOURCE = 'synapserobotics'
const COMPANY = 'Synapse Robotics'
const HOMEPAGE_URL = 'https://synapserobotics.ai/'

test('Synapse Robotics registers its exact education publisher with unresolved recruitment coverage', () => {
  const provider = getScraperCatalog().find((item) => item.source === SOURCE)

  assert.ok(provider, 'Expected Synapse Robotics provider to be registered in customProviders.json')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyName, COMPANY)
  assert.equal(provider.companyCareerPage, HOMEPAGE_URL)
  assert.deepEqual(provider.alternateCareerPages ?? [], [])
  assert.equal(provider.atsPlatform, 'current-configured-education-publisher-recruitment-inventory-unknown')
  assert.equal(provider.countryFilter, 'United States')
  assert.equal(provider.paginationStrategy, 'exact-current-configured-homepage-whole-raw-opening-closing')
  assert.equal(
    provider.extractionStrategy,
    'reviewed-education-publisher-and-recruitment-discovery',
  )
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedInventoryStatus, 'discovery-only')
  assert.equal(provider.sourceScopeComplete, false)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.normalizationProfile, 'engineering-default')
  assert.equal(provider.companyDomain, 'synapserobotics.ai')
  assert.match(provider.modulePath, /synapserobotics[\\/]script\.js$/i)
  assert.equal(Object.prototype.hasOwnProperty.call(companyAliases, COMPANY), false)
})

test('Synapse Robotics resolves from provider metadata and stays runnable through the scraper catalog', () => {
  const report = generateCompanyCoverageReport({
    csvText: 'Synapse Robotics,\n',
    catalog: getScraperCatalog(),
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['Synapse Robotics', SOURCE, COMPANY]],
  )

  const scraper = buildScrapers().find((item) => item.name === SOURCE)

  assert.ok(scraper, 'Expected buildScrapers() to return the Synapse Robotics sentinel scraper')
  assert.equal(typeof scraper.run, 'function')
  assert.equal(scraper.provider.source, SOURCE)
  assert.equal(scraper.provider.companyCareerPage, HOMEPAGE_URL)
  assert.match(scraper.dryRunFile, /synapserobotics[\\/]jobs\.json$/i)
})
