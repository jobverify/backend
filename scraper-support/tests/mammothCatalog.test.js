import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import companyAliases from '../providers/companyAliases.json' with { type: 'json' }
import { hydrateProviderCatalogEntry } from '../providers/index.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const mammothModulePath = path.resolve(currentDir, '../../scraper/mammoth/script.js')

const loadCatalogModule = async () => {
  try {
    return await import('../../scraper/mammoth/catalog.js')
  } catch {
    assert.fail('Expected Mammoth catalog module at ../../scraper/mammoth/catalog.js')
  }
}

test('Mammoth local catalog records the verified careers redirect and unknown vacancy scope', async () => {
  const {
    MAMMOTH_CATALOG,
    default: defaultCatalog,
  } = await loadCatalogModule()
  const provider = hydrateProviderCatalogEntry(MAMMOTH_CATALOG)

  assert.equal(defaultCatalog, MAMMOTH_CATALOG)
  assert.equal(provider.source, 'mammoth')
  assert.equal(provider.companyName, 'Mammoth')
  assert.equal(provider.officialBrandName, 'Mammoth Analytics')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyCareerPage, 'https://mammoth.io/')
  assert.equal(provider.companyDomain, 'mammoth.io')
  assert.equal(provider.officialAboutUrl, 'https://mammoth.io/about/')
  assert.equal(provider.historicalCareersUrl, 'https://mammoth.io/careers')
  assert.equal(provider.atsPlatform, 'official-company-site-no-public-careers')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(
    provider.paginationStrategy,
    'verified-homepage-plus-current-careers-redirect',
  )
  assert.equal(
    provider.extractionStrategy,
    'verified-first-party-homepage+declared-about-redirect+scoped-coverage-hold',
  )
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.normalizationProfile, 'engineering-default')
  assert.equal(provider.verifiedOn, '2026-12-29')
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.equal(provider.sourceScopeComplete, false)
  assert.equal(provider.lifecycleCleanupAllowed, false)
  assert.match(provider.verifiedSurfaceSummary, /HTTP 308 to \/careers\//)
  assert.match(provider.verifiedSurfaceSummary, /HTTP 301 to \/about\//)
  assert.match(provider.verifiedSurfaceSummary, /vacancy totals remain unknown/)
  assert.equal(provider.modulePath, mammothModulePath)
  assert.match(provider.dryRunFile, /mammoth[\\/]jobs\.json$/i)
  assert.equal(Object.prototype.hasOwnProperty.call(companyAliases, 'Mammoth'), false)
})

test('Mammoth backlog row matches directly from the local catalog metadata', async () => {
  const { MAMMOTH_CATALOG } = await loadCatalogModule()
  const report = generateCompanyCoverageReport({
    csvText: 'Mammoth\n',
    catalog: [MAMMOTH_CATALOG],
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['Mammoth', 'mammoth', 'Mammoth']],
  )
})
