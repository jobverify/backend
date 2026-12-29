import assert from 'node:assert/strict'
import test from 'node:test'

import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { hydrateProviderCatalogEntry } from '../providers/index.js'

const loadSolarIndustriesIndiaCatalog = async () => {
  try {
    return await import('../../scraper/solarindustriesindia/catalog.js')
  } catch {
    assert.fail('Expected Solar Industries India catalog module at ../../scraper/solarindustriesindia/catalog.js')
  }
}

test('Solar Industries India catalog captures the declared Darwinbox preview and unresolved vacancy coverage', async () => {
  const { SOLAR_INDUSTRIES_INDIA_CATALOG } = await loadSolarIndustriesIndiaCatalog()
  const provider = hydrateProviderCatalogEntry(SOLAR_INDUSTRIES_INDIA_CATALOG)

  assert.equal(provider.source, 'solarindustriesindia')
  assert.equal(provider.companyName, 'Solar Industries India')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyCareerPage, 'https://solargroup.darwinbox.in/ms/candidatev2/main/careers/allJobs')
  assert.equal(provider.homepageCareersEntryUrl, provider.companyCareerPage)
  assert.equal(provider.officialHomepageUrl, 'https://www.solargroup.com/')
  assert.equal(provider.officialBrandName, 'Solar Group')
  assert.equal(provider.legalEntityName, 'Solar Industries India Limited')
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.verifiedInventoryStatus, 'coverage-gap')
  assert.equal(provider.sourceScopeComplete, false)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.equal(provider.atsPlatform, 'darwinbox-employer-preview')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.paginationStrategy, 'homepage-and-declared-careers-page')
  assert.equal(provider.extractionStrategy, 'verified-employer-handoff-and-darwinbox-preview-review')
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.normalizationProfile, 'engineering-default')
  assert.equal(provider.companyDomain, 'solargroup.com')
  assert.equal(provider.verifiedOn, null)
  assert.equal(provider.lastPublisherReviewOn, '2026-12-29')
  assert.match(provider.modulePath, /solarindustriesindia[\\/]script\.js$/i)
  assert.match(provider.dryRunFile, /solarindustriesindia[\\/]jobs\.json$/i)
  assert.match(provider.verifiedSurfaceSummary, /December 29, 2026/i)
  assert.match(provider.verifiedSurfaceSummary, /two active Careers links/i)
  assert.match(provider.verifiedSurfaceSummary, /India and wider vacancy totals remain unknown/i)
})

test('Solar Industries India matches exact-name backlog coverage from the local catalog contract alone', async () => {
  const { SOLAR_INDUSTRIES_INDIA_CATALOG } = await loadSolarIndustriesIndiaCatalog()
  const report = generateCompanyCoverageReport({
    csvText: 'Solar Industries India\n',
    catalog: [hydrateProviderCatalogEntry(SOLAR_INDUSTRIES_INDIA_CATALOG)],
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['Solar Industries India', 'solarindustriesindia', 'Solar Industries India']],
  )
})
