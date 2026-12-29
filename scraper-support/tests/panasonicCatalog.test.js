import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import companyAliases from '../providers/companyAliases.json' with { type: 'json' }
import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import {
  buildScrapers,
  getScraperCatalog,
  hydrateProviderCatalogEntry,
} from '../providers/index.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const panasonicModulePath = path.resolve(currentDir, '../../scraper/panasonic/script.js')

const loadCatalogModule = async () => {
  try {
    return await import('../../scraper/panasonic/catalog.js')
  } catch {
    assert.fail('Expected Panasonic catalog module at ../../scraper/panasonic/catalog.js')
  }
}

const loadScriptModule = async () => {
  try {
    return await import('../../scraper/panasonic/script.js')
  } catch {
    assert.fail('Expected Panasonic scraper module at ../../scraper/panasonic/script.js')
  }
}

test('Panasonic local catalog records the official India careers handoff and TLS observation', async () => {
  const { PANASONIC_CATALOG } = await loadCatalogModule()
  const panasonic = await loadScriptModule()
  const provider = hydrateProviderCatalogEntry(PANASONIC_CATALOG)

  assert.equal(provider.source, 'panasonic')
  assert.equal(provider.companyName, 'Panasonic')
  assert.equal(provider.officialBrandName, 'Panasonic')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.companyCareerPage, 'https://www.panasonic.com/in/corporate.html')
  assert.equal(provider.officialIndiaCorporatePageUrl, 'https://www.panasonic.com/in/corporate.html')
  assert.equal(provider.officialCareersHandoffUrl, 'https://www.panasoniccareersindia.in/')
  assert.equal(provider.officialGlobalCareersUrl, 'https://holdings.panasonic/global/corporate/careers.html')
  assert.equal(provider.companyDomain, 'panasonic.com')
  assert.equal(provider.atsPlatform, 'official-company-careers')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.equal(provider.paginationStrategy, 'official-india-corporate-handoff')
  assert.equal(provider.extractionStrategy, 'verified-india-employer-handoff+terminal-tls-coverage-hold')
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.normalizationProfile, 'engineering-default')
  assert.equal(provider.verifiedOn, '2026-12-28')
  assert.match(provider.dryRunFile, /panasonic[\\/]jobs\.json$/i)
  assert.equal(provider.modulePath, panasonicModulePath)
  assert.match(provider.verifiedSurfaceSummary, /https:\/\/www\.panasoniccareersindia\.in\//i)
  assert.match(provider.verifiedSurfaceSummary, /expired TLS certificate before receiving an HTTP response/i)
  assert.match(provider.verifiedSurfaceSummary, /India and company-wide vacancy inventories are unknown/i)
  assert.equal(Object.prototype.hasOwnProperty.call(companyAliases, 'Panasonic'), false)
  assert.equal(Object.prototype.hasOwnProperty.call(companyAliases, 'Panasonic India'), false)

  assert.equal(panasonic.PROVIDER_METADATA.source, PANASONIC_CATALOG.source)
  assert.equal(panasonic.PROVIDER_METADATA.companyName, PANASONIC_CATALOG.companyName)
  assert.equal(panasonic.OFFICIAL_CAREERS_URL, PANASONIC_CATALOG.officialCareersHandoffUrl)
})

test('Panasonic and Panasonic India both collapse onto the same local Panasonic provider', async () => {
  const { PANASONIC_CATALOG } = await loadCatalogModule()
  const report = generateCompanyCoverageReport({
    csvText: 'Panasonic\nPanasonic India\n',
    catalog: [hydrateProviderCatalogEntry(PANASONIC_CATALOG)],
  })

  assert.equal(report.matchedCount, 2)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [
      ['Panasonic', 'panasonic', 'Panasonic'],
      ['Panasonic India', 'panasonic', 'Panasonic'],
    ],
  )
})

test('getScraperCatalog exposes the current Panasonic India publisher and matches both company names', async () => {
  const { PANASONIC_CATALOG } = await loadCatalogModule()
  const provider = getScraperCatalog().find((item) => item.source === 'panasonic')
  const scraper = buildScrapers().find((item) => item.name === 'panasonic')

  assert.ok(provider)
  assert.ok(scraper)
  assert.equal(provider.companyName, 'Panasonic')
  for (const key of ['companyCareerPage', 'officialCareersHandoffUrl', 'officialGlobalCareersUrl', 'authoritativeCurrentPublication', 'countryFilter']) {
    assert.equal(provider[key], PANASONIC_CATALOG[key])
  }
  assert.equal(Object.prototype.hasOwnProperty.call(companyAliases, 'Panasonic'), false)
  assert.equal(Object.prototype.hasOwnProperty.call(companyAliases, 'Panasonic India'), false)

  const report = generateCompanyCoverageReport({
    csvText: 'Panasonic\nPanasonic India\n',
    catalog: getScraperCatalog(),
    aliasMap: companyAliases,
  })

  assert.equal(report.matchedCount, 2)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [
      ['Panasonic', 'panasonic', 'Panasonic'],
      ['Panasonic India', 'panasonic', 'Panasonic'],
    ],
  )
})
