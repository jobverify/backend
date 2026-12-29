import assert from 'node:assert/strict'
import test from 'node:test'

import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { hydrateProviderCatalogEntry } from '../providers/index.js'

const loadIonicTradingCatalog = async () => {
  try {
    return await import('../../scraper/ionictrading/catalog.js')
  } catch {
    assert.fail('Expected Ionic Trading catalog module at ../../scraper/ionictrading/catalog.js')
  }
}

test('Ionic Trading catalog separates historical product navigation from vacancy evidence', async () => {
  const { IONIC_TRADING_CATALOG } = await loadIonicTradingCatalog()
  const provider = hydrateProviderCatalogEntry(IONIC_TRADING_CATALOG)

  assert.equal(provider.source, 'ionictrading')
  assert.equal(provider.companyName, 'Ionic Trading')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyCareerPage, 'https://ionic.trade/')
  assert.equal(provider.homepageUrl, 'https://ionic.trade/')
  assert.equal(provider.documentationUrl, 'https://dev.api.ionic.trade/docs')
  assert.equal(provider.officialBrandName, 'Ionic')
  assert.equal(provider.productTagline, 'Solana Trading Infrastructure')
  assert.equal(provider.atsPlatform, 'official-company-site-unresolved-listing-contract')
  assert.equal(provider.countryFilter, 'Global')
  assert.equal(provider.paginationStrategy, 'verified-first-party-homepage-only')
  assert.equal(
    provider.extractionStrategy,
    'verified-product-navigation-and-unknown-vacancy-inventory',
  )
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.normalizationProfile, 'engineering-default')
  assert.equal(provider.companyDomain, 'ionic.trade')
  assert.equal(provider.verifiedOn, '2026-12-28')
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.equal(provider.zeroResultPolicy, 'evidence-required')
  assert.equal(provider.sourceScopeComplete, false)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.deepEqual(provider.adjacentRouteUrls, [
    'https://ionic.trade/about',
    'https://ionic.trade/careers',
    'https://ionic.trade/jobs',
    'https://ionic.trade/contact',
  ])
  assert.match(provider.modulePath, /ionictrading[\\/]script\.js$/i)
  assert.match(provider.dryRunFile, /ionictrading[\\/]jobs\.json$/i)
  assert.match(provider.verifiedSurfaceSummary, /https:\/\/ionic\.trade\//i)
  assert.match(provider.verifiedSurfaceSummary, /timed out/i)
  assert.match(provider.verifiedSurfaceSummary, /historical Ionic marketing page/i)
  assert.match(provider.verifiedSurfaceSummary, /vacancy totals remain unknown/i)
})

test('Ionic Trading exact-name backlog rows resolve from local provider metadata without shared registry edits', async () => {
  const { IONIC_TRADING_CATALOG } = await loadIonicTradingCatalog()
  const report = generateCompanyCoverageReport({
    csvText: 'Ionic Trading\n',
    catalog: [hydrateProviderCatalogEntry(IONIC_TRADING_CATALOG)],
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['Ionic Trading', 'ionictrading', 'Ionic Trading']],
  )
})
