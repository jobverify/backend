import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { getScraperCatalog, hydrateProviderCatalogEntry } from '../providers/index.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const modulePath = path.resolve(currentDir, '../../scraper/marico/script.js')

const loadCatalogModule = async () => {
  try {
    return await import('../../scraper/marico/catalog.js')
  } catch {
    assert.fail('Expected Marico catalog module at ../../scraper/marico/catalog.js')
  }
}

const loadScraperModule = async () => {
  try {
    return await import('../../scraper/marico/script.js')
  } catch {
    assert.fail('Expected Marico scraper module at ../../scraper/marico/script.js')
  }
}

test('Marico local catalog records the current first-party TurboHire handoff', async () => {
  const { MARICO_CATALOG } = await loadCatalogModule()
  const marico = await loadScraperModule()
  const provider = hydrateProviderCatalogEntry(MARICO_CATALOG)

  assert.equal(provider.source, 'marico')
  assert.equal(provider.companyName, 'Marico')
  assert.equal(provider.officialBrandName, 'Marico Limited')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.homepageUrl, 'https://marico.com/')
  assert.equal(provider.companyCareerPage, 'https://marico.com/india/careers/work-with-us')
  assert.equal(provider.publicBoardUrl, 'https://marico.turbohire.co/')
  assert.equal(provider.sampleJobUrl, undefined)
  assert.equal(provider.companyDomain, 'marico.com')
  assert.equal(provider.atsPlatform, 'turbohire')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.paginationStrategy, 'unfiltered-turbohire-career-board-with-closing-validation')
  assert.equal(
    provider.extractionStrategy,
    'verified-first-party-handoff-and-configured-turbohire-inventory',
  )
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.normalizationProfile, 'engineering-default')
  assert.equal(provider.verifiedOn, '2026-12-28')
  assert.equal(provider.verifiedPublicOpeningCount, undefined)
  assert.equal(provider.modulePath, modulePath)
  assert.match(provider.dryRunFile, /marico[\\/]jobs\.json$/i)
  assert.match(provider.verifiedSurfaceSummary, /December 28, 2026/i)
  assert.match(provider.verifiedSurfaceSummary, /https:\/\/marico\.turbohire\.co\//i)
  assert.match(provider.verifiedSurfaceSummary, /company-wide totals are unverified/i)
  assert.equal(getScraperCatalog().find(row => row.source === 'marico').publicBoardUrl, provider.publicBoardUrl)

  assert.equal(marico.PROVIDER_METADATA.source, MARICO_CATALOG.source)
  assert.equal(marico.PROVIDER_METADATA.companyName, MARICO_CATALOG.companyName)
  assert.equal(marico.PROVIDER_METADATA.publicBoardUrl, MARICO_CATALOG.publicBoardUrl)
})

test('Marico exact backlog row resolves directly from local provider metadata', async () => {
  const { MARICO_CATALOG } = await loadCatalogModule()
  const report = generateCompanyCoverageReport({
    csvText: 'Marico\n',
    catalog: [hydrateProviderCatalogEntry(MARICO_CATALOG)],
  })

  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['Marico', 'marico', 'Marico']],
  )
})

test('Marico hydrated local catalog stays script-runner compatible for central registry integration', async () => {
  const { MARICO_CATALOG } = await loadCatalogModule()
  const provider = hydrateProviderCatalogEntry(MARICO_CATALOG)
  const module = await import(pathToFileURL(provider.modulePath).href)

  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyName, 'Marico')
  assert.equal(provider.companyCareerPage, 'https://marico.com/india/careers/work-with-us')
  assert.equal(provider.companyDomain, 'marico.com')
  assert.equal(provider.atsPlatform, 'turbohire')
  assert.match(provider.modulePath, /marico[\\/]script\.js$/i)
  assert.match(provider.dryRunFile, /marico[\\/]jobs\.json$/i)
  assert.equal(typeof module.run, 'function')
})
