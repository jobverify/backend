import assert from 'node:assert/strict'
import test from 'node:test'

import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { hydrateProviderCatalogEntry } from '../providers/index.js'

const loadCatalogModule = async () => {
  try {
    return await import('../../scraper/kreditbee/catalog.js')
  } catch {
    assert.fail('Expected KreditBee catalog module at ../../scraper/kreditbee/catalog.js')
  }
}

const loadScraperModule = async () => {
  try {
    return await import('../../scraper/kreditbee/script.js')
  } catch {
    assert.fail('Expected KreditBee scraper module at ../../scraper/kreditbee/script.js')
  }
}

test('KreditBee local catalog documents the published Darwinbox portal and access hold', async () => {
  const { KREDITBEE_CATALOG } = await loadCatalogModule()
  const kreditbee = await loadScraperModule()
  const provider = hydrateProviderCatalogEntry(KREDITBEE_CATALOG)

  assert.equal(provider.source, 'kreditbee')
  assert.equal(provider.companyName, 'KreditBee')
  assert.equal(provider.officialBrandName, 'KreditBee')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyCareerPage, 'https://www.kreditbee.in/careers')
  assert.equal(provider.homepageUrl, 'https://www.kreditbee.in/')
  assert.equal(provider.sitemapUrl, 'https://www.kreditbee.in/sitemap.xml')
  assert.deepEqual(provider.verifiedDetailProbeUrls, [
    'https://www.kreditbee.in/careers/data-engineer',
    'https://www.kreditbee.in/careers/Team-Lead',
  ])
  assert.equal(provider.companyDomain, 'kreditbee.in')
  assert.equal(provider.atsPlatform, 'darwinbox')
  assert.equal(KREDITBEE_CATALOG.publicPortalUrl, 'https://kreditbee.darwinbox.in/ms/candidatev2/main/careers/home')
  assert.equal(KREDITBEE_CATALOG.nativeCompanyConfigUrl,
    'https://kreditbee.darwinbox.in/ms/candidateapi/getCompanyConfig?is_preview=false&companyId=main')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.paginationStrategy, 'verified-first-party-careers-handoff-plus-darwinbox-access-check')
  assert.equal(
    provider.extractionStrategy,
    'active-kreditbee-client+published-darwinbox-configuration+scoped-access-hold',
  )
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.normalizationProfile, 'engineering-default')
  assert.equal(provider.verifiedOn, '2026-12-29')
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.equal(provider.sourceScopeComplete, false)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.match(provider.verifiedSurfaceSummary, /Cloudflare HTTP 403/)
  assert.match(provider.verifiedSurfaceSummary, /vacancy totals remain unknown/)
  assert.match(provider.modulePath, /kreditbee[\\/]script\.js$/i)
  assert.match(provider.dryRunFile, /kreditbee[\\/]jobs\.json$/i)

  assert.equal(kreditbee.PROVIDER_METADATA.source, provider.source)
  assert.equal(kreditbee.PROVIDER_METADATA.companyName, provider.companyName)
  assert.equal(kreditbee.PROVIDER_METADATA.companyCareerPage, provider.companyCareerPage)
  assert.equal(kreditbee.PROVIDER_METADATA.sitemapUrl, provider.sitemapUrl)
})

test('KreditBee exact backlog row matches from the local provider contract without aliases', async () => {
  const { KREDITBEE_CATALOG } = await loadCatalogModule()
  const report = generateCompanyCoverageReport({
    csvText: 'KreditBee\n',
    catalog: [hydrateProviderCatalogEntry(KREDITBEE_CATALOG)],
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['KreditBee', 'kreditbee', 'KreditBee']],
  )
})
