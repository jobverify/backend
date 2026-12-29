import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { hydrateProviderCatalogEntry } from '../providers/index.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const modulePath = path.resolve(currentDir, '../../scraper/iprogrammersolutions/script.js')

const loadCatalogModule = async () => {
  try {
    return await import('../../scraper/iprogrammersolutions/catalog.js')
  } catch {
    assert.fail('Expected Iprogrammer Solutions catalog module at ../../scraper/iprogrammersolutions/catalog.js')
  }
}

test('Iprogrammer Solutions local catalog records the held official homepage with unknown inventory', async () => {
  const { IPROGRAMMER_SOLUTIONS_CATALOG, default: defaultCatalog } = await loadCatalogModule()
  const provider = hydrateProviderCatalogEntry(IPROGRAMMER_SOLUTIONS_CATALOG)

  assert.equal(defaultCatalog, IPROGRAMMER_SOLUTIONS_CATALOG)
  assert.equal(provider.source, 'iprogrammersolutions')
  assert.equal(provider.companyName, 'Iprogrammer Solutions')
  assert.equal(provider.officialBrandName, 'iProgrammer Solutions')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.homepageUrl, 'https://iprogrammer.com/')
  assert.equal(provider.companyCareerPage, 'https://iprogrammer.com/')
  assert.equal(provider.companyDomain, 'iprogrammer.com')
  assert.equal(provider.atsPlatform, 'official-homepage-and-employer-announcement')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.paginationStrategy, 'exact-homepage-before-employer-announcement')
  assert.equal(provider.extractionStrategy, 'native-http-boundary-and-employer-authority')
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.normalizationProfile, 'engineering-default')
  assert.equal(provider.verifiedOn, null)
  assert.equal(provider.lastPublisherReviewOn, '2026-12-27')
  assert.match(provider.verifiedSurfaceSummary, /HTTP 403 from the exact iProgrammer Solutions homepage/i)
  assert.equal(provider.verificationDisposition, 'official-homepage-http-403')
  assert.equal(provider.verifiedPublicJobCount, null)
  assert.equal(provider.verifiedIndiaJobCount, null)
  assert.equal(provider.verifiedObservedIndiaSubsetCount, null)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.equal(provider.modulePath, modulePath)
  assert.match(provider.dryRunFile, /iprogrammersolutions[\\/]jobs\.json$/i)
})

test('Iprogrammer Solutions backlog row matches directly from the local catalog', async () => {
  const { IPROGRAMMER_SOLUTIONS_CATALOG } = await loadCatalogModule()
  const report = generateCompanyCoverageReport({
    csvText: 'Iprogrammer Solutions\n',
    catalog: [hydrateProviderCatalogEntry(IPROGRAMMER_SOLUTIONS_CATALOG)],
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
})
