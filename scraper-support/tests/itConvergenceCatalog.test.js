import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { getScraperCatalog, hydrateProviderCatalogEntry } from '../providers/index.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const modulePath = path.resolve(currentDir, '../../scraper/itconvergence/script.js')

const loadCatalogModule = async () => {
  try {
    return await import('../../scraper/itconvergence/catalog.js')
  } catch {
    assert.fail('Expected IT Convergence catalog module at ../../scraper/itconvergence/catalog.js')
  }
}

test('IT Convergence catalog selects the live Salesforce board and requires current evidence', async () => {
  const { IT_CONVERGENCE_CATALOG, default: defaultCatalog } = await loadCatalogModule()
  const provider = hydrateProviderCatalogEntry(IT_CONVERGENCE_CATALOG)

  assert.equal(defaultCatalog, IT_CONVERGENCE_CATALOG)
  assert.equal(provider.source, 'itconvergence')
  assert.equal(provider.companyName, 'IT Convergence')
  assert.equal(provider.officialBrandName, 'IT Convergence')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyCareerPage, 'https://www.itconvergence.com/careers/')
  assert.equal(provider.homepageUrl, 'https://www.itconvergence.com/')
  assert.equal(provider.atsPlatform, 'salesforce-sites')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.paginationStrategy, 'reconciled-public-vacancy-table-before-country-filter')
  assert.equal(
    provider.extractionStrategy,
    'reciprocal-career-board+paired-role-specific-details-and-application-links',
  )
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.normalizationProfile, 'engineering-default')
  assert.equal(provider.companyDomain, 'itconvergence.com')
  assert.equal(provider.verifiedOn, null)
  assert.match(provider.dryRunFile, /itconvergence[\\/]jobs\.json$/i)
  assert.equal(provider.modulePath, modulePath)
  const selected = getScraperCatalog().find(row => row.source === provider.source)
  for (const row of [provider, selected]) {
    assert.equal(row.zeroResultPolicy, 'evidence-required')
    assert.equal(row.jobsBoardUrl, 'https://itconvergence.my.salesforce-sites.com/careers/')
    assert.equal(row.latestPublicInventoryCheck.indiaJobs, 4)
    assert.equal(row.verifiedIndiaJobCount, null)
    assert.equal(row.lifecycleCleanupAllowed, false)
  }
})

test('IT Convergence exact backlog row resolves directly from the local provider metadata', async () => {
  const { IT_CONVERGENCE_CATALOG } = await loadCatalogModule()
  const report = generateCompanyCoverageReport({
    csvText: 'IT Convergence\n',
    catalog: [hydrateProviderCatalogEntry(IT_CONVERGENCE_CATALOG)],
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['IT Convergence', 'itconvergence', 'IT Convergence']],
  )
})

test('IT Convergence hydrated local catalog stays script-runner compatible for later registry integration', async () => {
  const { IT_CONVERGENCE_CATALOG } = await loadCatalogModule()
  const provider = hydrateProviderCatalogEntry(IT_CONVERGENCE_CATALOG)
  const module = await import(pathToFileURL(provider.modulePath).href)

  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyCareerPage, IT_CONVERGENCE_CATALOG.companyCareerPage)
  assert.equal(provider.companyDomain, 'itconvergence.com')
  assert.equal(provider.atsPlatform, 'salesforce-sites')
  assert.match(provider.modulePath, /itconvergence[\\/]script\.js$/i)
  assert.match(provider.dryRunFile, /itconvergence[\\/]jobs\.json$/i)
  assert.equal(typeof module.run, 'function')
})
