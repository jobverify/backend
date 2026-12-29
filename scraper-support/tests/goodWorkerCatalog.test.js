import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { generateCompanyCoverageReport } from '../providers/companyCoverage.js'
import { hydrateProviderCatalogEntry } from '../providers/index.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const modulePath = path.resolve(currentDir, '../../scraper/goodworker/script.js')

const loadCatalogModule = async () => {
  try {
    return await import('../../scraper/goodworker/catalog.js')
  } catch {
    assert.fail('Expected GoodWorker catalog module at ../../scraper/goodworker/catalog.js')
  }
}

const loadScriptModule = async () => {
  try {
    return await import('../../scraper/goodworker/script.js')
  } catch {
    assert.fail('Expected GoodWorker scraper module at ../../scraper/goodworker/script.js')
  }
}

const buildCatalogReadyProvider = (catalogEntry) => hydrateProviderCatalogEntry({
  ...catalogEntry,
  modulePath,
})

test('GoodWorker local catalog records the verified parking handoff and keeps the configured India scope', async () => {
  const { GOODWORKER_CATALOG, default: defaultCatalog } = await loadCatalogModule()
  const goodWorker = await loadScriptModule()
  const provider = buildCatalogReadyProvider(GOODWORKER_CATALOG)

  assert.equal(defaultCatalog, GOODWORKER_CATALOG)
  assert.equal(provider.source, 'goodworker')
  assert.equal(provider.companyName, 'GoodWorker')
  assert.equal(provider.officialBrandName, 'GoodWorker')
  assert.equal(provider.adapter, 'script')
  assert.equal(provider.homepageUrl, 'https://goodworker.in/')
  assert.equal(provider.companyCareerPage, 'https://goodworker.in/careers')
  assert.deepEqual(provider.firstPartyTimeoutUrls, [
    'https://goodworker.in/',
    'https://goodworker.in/careers',
  ])
  assert.equal(provider.atsPlatform, 'official-company-site-no-public-careers')
  assert.equal(provider.countryFilter, 'India')
  assert.equal(provider.paginationStrategy, 'exact-configured-entries-plus-declared-parking-lander')
  assert.equal(provider.extractionStrategy, 'parked-domain-lander')
  assert.equal(provider.parser, 'custom-script')
  assert.equal(provider.normalizationProfile, 'engineering-default')
  assert.equal(provider.companyDomain, 'goodworker.in')
  assert.equal(provider.authoritativeCurrentPublication, true)
  assert.equal(provider.verifiedOn, '2026-12-29')
  assert.match(provider.verifiedSurfaceSummary, /December 29, 2026/i)
  assert.match(provider.verifiedSurfaceSummary, /https:\/\/goodworker\.in\//i)
  assert.match(provider.verifiedSurfaceSummary, /https:\/\/goodworker\.in\/careers/i)
  assert.match(provider.verifiedSurfaceSummary, /GoDaddy parking template/i)
  assert.match(provider.verifiedSurfaceSummary, /company-wide vacancy totals are unknown/i)
  assert.equal(provider.modulePath, modulePath)
  assert.match(provider.dryRunFile, /goodworker[\\/]jobs\.json$/i)

  assert.equal(goodWorker.PROVIDER_METADATA.source, provider.source)
  assert.equal(goodWorker.PROVIDER_METADATA.companyName, provider.companyName)
  assert.equal(goodWorker.PROVIDER_METADATA.companyCareerPage, provider.companyCareerPage)
})

test('GoodWorker exact backlog row resolves from the local provider contract without alias churn', async () => {
  const { GOODWORKER_CATALOG } = await loadCatalogModule()
  const report = generateCompanyCoverageReport({
    csvText: 'GoodWorker\n',
    catalog: [buildCatalogReadyProvider(GOODWORKER_CATALOG)],
    aliasMap: {},
  })

  assert.equal(report.totalRows, 1)
  assert.equal(report.candidateRows, 1)
  assert.equal(report.matchedCount, 1)
  assert.equal(report.unmatchedCount, 0)
  assert.deepEqual(
    report.matched.map((item) => [item.companyName, item.source, item.provider?.companyName ?? null]),
    [['GoodWorker', 'goodworker', 'GoodWorker']],
  )
})
