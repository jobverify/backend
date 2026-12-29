import assert from 'node:assert/strict'
import test from 'node:test'

import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import companyAliases from '../providers/companyAliases.json' with { type: 'json' }
import {
  buildScrapers,
  getScraperCatalog,
  hydrateProviderCatalogEntry,
} from '../providers/index.js'

const loadAkshayakalpaCatalog = async () => {
  try {
    return await import('../../scraper/akshayakalpa/catalog.js')
  } catch {
    assert.fail('Expected Akshayakalpa catalog module at ../../scraper/akshayakalpa/catalog.js')
  }
}

test('Akshayakalpa provider metadata captures the verified first-party no-public-careers surface without aliases', async () => {
  const { AKSHAYAKALPA_CATALOG } = await loadAkshayakalpaCatalog()
  const provider = hydrateProviderCatalogEntry(AKSHAYAKALPA_CATALOG)

  assert.equal(provider.source, 'akshayakalpa')
  assert.equal(provider.companyName, 'Akshayakalpa')
  assert.equal(provider.officialBrandName, 'Akshayakalpa Organic')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyCareerPage, 'https://akshayakalpa.org/')
  assert.equal(provider.companyDomain, 'akshayakalpa.org')
  assert.equal(provider.atsPlatform, 'official-company-site-no-public-careers')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(
    provider.paginationStrategy,
    'current-exact-corporate-publisher-review',
  )
  assert.equal(
    provider.extractionStrategy,
    'matching-official-organization-subject-and-legal-brand',
  )
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.normalizationProfile, 'engineering-default')
  assert.equal(provider.verifiedOn, '2026-07-15')
  assert.match(provider.modulePath, /akshayakalpa[\\/]script\.js$/i)
  assert.equal(provider.lastPublisherReviewOn, '2026-12-29')
  assert.equal(provider.verifiedOrganizationSubject, 'https://akshayakalpa.org/#organization')
  assert.equal(provider.verifiedLegalOrganizationName, 'Akshayakalpa Farms and Foods Private Limited')
  assert.equal(provider.verifiedInventoryStatus, 'coverage-gap')
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.equal(Object.prototype.hasOwnProperty.call(companyAliases, 'Akshayakalpa'), false)
})

test('Akshayakalpa backlog row matches directly from provider metadata without alias churn', async () => {
  const { AKSHAYAKALPA_CATALOG } = await loadAkshayakalpaCatalog()
  const report = generateCompanyCoverageReport({
    csvText: 'Akshayakalpa\n',
    catalog: [hydrateProviderCatalogEntry(AKSHAYAKALPA_CATALOG)],
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['Akshayakalpa', 'akshayakalpa', 'Akshayakalpa']],
  )
})

test('buildScrapers and company coverage resolve Akshayakalpa from the shared catalog', () => {
  const provider = getScraperCatalog().find((item) => item.source === 'akshayakalpa')
  const scraper = buildScrapers().find((item) => item.name === 'akshayakalpa')

  assert.ok(provider)
  assert.ok(scraper)
  assert.equal(provider.companyName, 'Akshayakalpa')
  assert.equal(provider.companyCareerPage, 'https://akshayakalpa.org/')
  assert.match(scraper.dryRunFile, /akshayakalpa[\\/]jobs\.json$/i)

  const report = generateCompanyCoverageReport({
    csvText: 'Akshayakalpa\n',
    catalog: getScraperCatalog(),
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['Akshayakalpa', 'akshayakalpa', 'Akshayakalpa']],
  )
})
